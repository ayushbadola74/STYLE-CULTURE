"""Validated, batched CSV bulk product importer for thousands of catalog records."""

from __future__ import annotations

import csv
import io
import json
import re
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Literal, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.catalog import Category, Product, ProductImage
from app.models.marketplace import Brand, Collection, CollectionProduct
from app.schemas.marketplace import BulkImportResultResponse, BulkImportRowError

CSV_TEMPLATE_HEADERS = [
    "sku",
    "name",
    "brand",
    "category_slug",
    "price",
    "discount_percentage",
    "color",
    "style",
    "gender",
    "sizes",
    "occasions",
    "rating",
    "description",
    "why_suits",
    "image_url",
    "affiliate_url",
    "collections",
    "specifications_json",
    "is_trending",
    "is_best_seller",
    "is_featured",
    "is_demo",
    "is_active",
]

_SLUG_CLEAN_RE = re.compile(r"[^a-z0-9]+")
_BATCH_SIZE = 200
_MAX_ERRORS_REPORTED = 200


def _slugify(value: str) -> str:
    return _SLUG_CLEAN_RE.sub("-", value.strip().lower()).strip("-")


def _parse_bool(raw: Optional[str], default: bool = False) -> bool:
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in {"1", "true", "yes", "y"}


def _parse_csv_list(raw: Optional[str]) -> Optional[List[str]]:
    if not raw or not raw.strip():
        return None
    items = [part.strip() for part in raw.split("|") if part.strip()]
    return items or None


def generate_csv_template() -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(CSV_TEMPLATE_HEADERS)
    writer.writerow(
        [
            "SUPPLIER-SKU-001",
            "Sample Supplier Linen Shirt",
            "Example Brand",
            "shirts",
            "1299.00",
            "10",
            "Black",
            "Smart Casual",
            "Men",
            "S|M|L|XL",
            "Dinner|Office|Casual",
            "4.5",
            "Replace with real supplier product description.",
            "Optional styling note.",
            "https://your-cdn.example.com/product-front.jpg",
            "https://partner-store.example.com/product",
            "new-arrivals|summer-edit",
            '{"fabric":"100% Linen","fit":"Relaxed"}',
            "false",
            "false",
            "false",
            "false",
            "true",
        ]
    )
    return buf.getvalue()


def import_products_from_csv(
    db: Session,
    csv_bytes: bytes,
    mode: Literal["create_only", "upsert"] = "create_only",
    dry_run: bool = False,
) -> BulkImportResultResponse:
    """
    Import products from UTF-8 CSV with full row validation, duplicate detection,
    and safe modes:
      - create_only: skips existing SKUs (NEVER silently overwrites!)
      - upsert: updates existing SKUs ONLY when admin explicitly selects upsert mode
    """
    try:
        text = csv_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        return BulkImportResultResponse(
            mode=mode,
            dry_run=dry_run,
            error_count=1,
            errors=[BulkImportRowError(row=0, message="CSV file must be UTF-8 encoded.")],
            summary="Import failed: invalid file encoding.",
        )

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        return BulkImportResultResponse(
            mode=mode,
            dry_run=dry_run,
            error_count=1,
            errors=[BulkImportRowError(row=0, message="CSV file is empty or missing headers.")],
            summary="Import failed: missing CSV headers.",
        )

    required_headers = {"sku", "name", "brand", "category_slug", "price"}
    present_headers = {h.strip().lower() for h in reader.fieldnames if h}
    missing_headers = sorted(required_headers - present_headers)
    if missing_headers:
        return BulkImportResultResponse(
            mode=mode,
            dry_run=dry_run,
            error_count=1,
            errors=[
                BulkImportRowError(
                    row=0,
                    field=",".join(missing_headers),
                    message=f"Missing required CSV column(s): {', '.join(missing_headers)}.",
                )
            ],
            summary="Import aborted due to missing required columns.",
        )

    # Preload lookup caches for high-throughput thousands-of-rows imports
    cat_by_slug: Dict[str, Category] = {
        c.slug.lower(): c for c in db.scalars(select(Category)).all()
    }
    cat_by_name: Dict[str, Category] = {
        c.name.lower(): c for c in db.scalars(select(Category)).all()
    }
    brand_by_slug: Dict[str, Brand] = {
        b.slug.lower(): b for b in db.scalars(select(Brand)).all()
    }
    coll_by_slug: Dict[str, Collection] = {
        c.slug.lower(): c for c in db.scalars(select(Collection)).all()
    }
    existing_by_sku: Dict[str, Product] = {
        p.sku.lower(): p for p in db.scalars(select(Product)).all()
    }

    errors: List[BulkImportRowError] = []
    seen_skus_in_file: set[str] = set()
    total_rows = 0
    created_count = 0
    updated_count = 0
    skipped_count = 0
    pending_in_batch = 0

    def add_error(row_num: int, sku_val: Optional[str], field: str, message: str) -> None:
        if len(errors) < _MAX_ERRORS_REPORTED:
            errors.append(BulkImportRowError(row=row_num, sku=sku_val, field=field, message=message))

    for row_num, raw_row in enumerate(reader, start=2):
        row = {
            (k or "").strip().lower(): (v.strip() if isinstance(v, str) else "")
            for k, v in raw_row.items()
        }
        if not any(row.values()):
            continue
        total_rows += 1

        sku = row.get("sku", "")
        name = row.get("name", "")
        brand_name = row.get("brand", "")
        cat_key = row.get("category_slug", "").lower()
        raw_price = row.get("price", "")

        row_invalid = False
        if not sku:
            add_error(row_num, None, "sku", "SKU is required.")
            row_invalid = True
        elif sku.lower() in seen_skus_in_file:
            add_error(row_num, sku, "sku", f"Duplicate SKU '{sku}' found inside CSV file.")
            row_invalid = True
        else:
            seen_skus_in_file.add(sku.lower())

        if not name:
            add_error(row_num, sku or None, "name", "Product name is required.")
            row_invalid = True
        if not brand_name:
            add_error(row_num, sku or None, "brand", "Brand is required.")
            row_invalid = True

        category = cat_by_slug.get(cat_key) or cat_by_name.get(cat_key)
        if category is None:
            add_error(
                row_num,
                sku or None,
                "category_slug",
                f"Category '{row.get('category_slug', '')}' does not exist.",
            )
            row_invalid = True

        try:
            price = Decimal(raw_price)
            if price < 0:
                raise InvalidOperation()
        except (InvalidOperation, ValueError):
            add_error(row_num, sku or None, "price", f"Invalid price '{raw_price}'. Must be >= 0.")
            price = Decimal("0")
            row_invalid = True

        discount = Decimal("0.00")
        raw_discount = row.get("discount_percentage", "")
        if raw_discount:
            try:
                discount = Decimal(raw_discount)
                if discount < 0 or discount > 100:
                    raise InvalidOperation()
            except (InvalidOperation, ValueError):
                add_error(
                    row_num, sku or None, "discount_percentage", "Discount must be between 0 and 100."
                )
                row_invalid = True

        rating: Optional[Decimal] = None
        raw_rating = row.get("rating", "")
        if raw_rating:
            try:
                rating = Decimal(raw_rating)
                if rating < 0 or rating > 5:
                    raise InvalidOperation()
            except (InvalidOperation, ValueError):
                add_error(row_num, sku or None, "rating", "Rating must be between 0 and 5.")
                row_invalid = True

        image_url = row.get("image_url", "")
        if image_url and not (image_url.startswith("http://") or image_url.startswith("https://")):
            add_error(row_num, sku or None, "image_url", "image_url must start with http:// or https://.")
            row_invalid = True

        affiliate_url = row.get("affiliate_url", "")
        if affiliate_url and not (
            affiliate_url.startswith("http://") or affiliate_url.startswith("https://")
        ):
            add_error(
                row_num, sku or None, "affiliate_url", "affiliate_url must start with http:// or https://."
            )
            row_invalid = True

        specs: Optional[Dict[str, Any]] = None
        raw_specs = row.get("specifications_json", "")
        if raw_specs:
            try:
                parsed = json.loads(raw_specs)
                if not isinstance(parsed, dict):
                    raise ValueError()
                specs = parsed
            except (json.JSONDecodeError, ValueError):
                add_error(
                    row_num, sku or None, "specifications_json", "Must be a valid JSON object."
                )
                row_invalid = True

        if row_invalid:
            continue

        existing_product = existing_by_sku.get(sku.lower())
        if existing_product is not None and mode == "create_only":
            skipped_count += 1
            continue

        # Resolve or lazily create brand record in non-dry-run mode
        brand_slug = _slugify(brand_name)
        brand_obj = brand_by_slug.get(brand_slug)
        if brand_obj is None and not dry_run and brand_slug:
            brand_obj = Brand(name=brand_name, slug=brand_slug, is_active=True)
            db.add(brand_obj)
            db.flush()
            brand_by_slug[brand_slug] = brand_obj

        if existing_product is not None and mode == "upsert":
            if not dry_run:
                existing_product.name = name
                existing_product.brand = brand_name
                existing_product.brand_id = brand_obj.id if brand_obj else existing_product.brand_id
                existing_product.category_id = category.id  # type: ignore[union-attr]
                existing_product.price = price
                existing_product.discount_percentage = discount
                if row.get("color"):
                    existing_product.color = row["color"]
                if row.get("style"):
                    existing_product.style = row["style"]
                if row.get("gender"):
                    existing_product.gender = row["gender"]
                if row.get("sizes"):
                    existing_product.sizes = _parse_csv_list(row["sizes"])
                if row.get("occasions"):
                    existing_product.occasions = _parse_csv_list(row["occasions"])
                if rating is not None:
                    existing_product.rating = rating
                if row.get("description"):
                    existing_product.description = row["description"]
                if row.get("why_suits"):
                    existing_product.why_suits = row["why_suits"]
                if affiliate_url:
                    existing_product.affiliate_url = affiliate_url
                if specs is not None:
                    existing_product.specifications = specs
                if row.get("is_trending"):
                    existing_product.is_trending = _parse_bool(row["is_trending"])
                if row.get("is_best_seller"):
                    existing_product.is_best_seller = _parse_bool(row["is_best_seller"])
                if row.get("is_featured"):
                    existing_product.is_featured = _parse_bool(row["is_featured"])
                if row.get("is_demo"):
                    existing_product.is_demo = _parse_bool(row["is_demo"])
                if row.get("is_active"):
                    existing_product.is_active = _parse_bool(row["is_active"], default=True)
                pending_in_batch += 1
            updated_count += 1
            target_product = existing_product
        else:
            if dry_run:
                created_count += 1
                continue
            target_product = Product(
                sku=sku,
                name=name,
                brand=brand_name,
                brand_id=brand_obj.id if brand_obj else None,
                category_id=category.id,  # type: ignore[union-attr]
                price=price,
                currency="INR",
                discount_percentage=discount,
                color=row.get("color") or None,
                style=row.get("style") or None,
                gender=row.get("gender") or None,
                sizes=_parse_csv_list(row.get("sizes")),
                occasions=_parse_csv_list(row.get("occasions")),
                rating=rating,
                description=row.get("description") or None,
                why_suits=row.get("why_suits") or None,
                affiliate_url=affiliate_url or None,
                specifications=specs,
                is_trending=_parse_bool(row.get("is_trending")),
                is_best_seller=_parse_bool(row.get("is_best_seller")),
                is_featured=_parse_bool(row.get("is_featured")),
                is_demo=_parse_bool(row.get("is_demo")),
                is_active=_parse_bool(row.get("is_active"), default=True),
            )
            db.add(target_product)
            db.flush()
            existing_by_sku[sku.lower()] = target_product
            if image_url:
                db.add(
                    ProductImage(
                        product_id=target_product.id,
                        image_url=image_url,
                        alt_text=name,
                        is_primary=True,
                        sort_order=0,
                    )
                )
            created_count += 1
            pending_in_batch += 1

        # Optional collection assignments (pipe-separated slugs)
        coll_slugs = _parse_csv_list(row.get("collections"))
        if coll_slugs and not dry_run:
            for c_slug in coll_slugs:
                coll = coll_by_slug.get(c_slug.lower())
                if coll is None:
                    continue
                exists_link = db.scalar(
                    select(CollectionProduct.id).where(
                        CollectionProduct.collection_id == coll.id,
                        CollectionProduct.product_id == target_product.id,
                    )
                )
                if exists_link is None:
                    db.add(
                        CollectionProduct(
                            collection_id=coll.id,
                            product_id=target_product.id,
                            display_order=0,
                        )
                    )

        if not dry_run and pending_in_batch >= _BATCH_SIZE:
            db.commit()
            pending_in_batch = 0

    if not dry_run and pending_in_batch > 0:
        db.commit()

    error_count = len(errors)
    prefix = "[DRY RUN] " if dry_run else ""
    summary = (
        f"{prefix}Processed {total_rows} row(s): "
        f"{created_count} created, {updated_count} updated, "
        f"{skipped_count} skipped, {error_count} error(s)."
    )

    return BulkImportResultResponse(
        mode=mode,
        dry_run=dry_run,
        total_rows=total_rows,
        created_count=created_count,
        updated_count=updated_count,
        skipped_count=skipped_count,
        error_count=error_count,
        errors=errors,
        summary=summary,
    )
