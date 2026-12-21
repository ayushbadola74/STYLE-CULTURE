from typing import List, Dict, Any, Optional

def optimize_outfit_budget(products: List[Dict[str, Any]], user_budget: float, style: str, occasion: str) -> Optional[Dict[str, Any]]:
    """
    Budget Optimizer Engine for STYLECULTURE.
    Ensures total outfit price strictly does not exceed user_budget.
    """
    tops = [p for p in products if p.get("category") in ["Shirts", "T-shirts", "Polo Shirts", "Sweaters"]]
    bottoms = [p for p in products if p.get("category") in ["Jeans", "Trousers"]]
    shoes = [p for p in products if p.get("category") in ["Sneakers", "Formal Shoes"]]
    accs = [p for p in products if p.get("category") in ["Watches", "Belts", "Accessories", "Bags", "Jackets"]]

    # Sort items by price ascending to maximize chance of fitting budget
    tops.sort(key=lambda x: x["price"])
    bottoms.sort(key=lambda x: x["price"])
    shoes.sort(key=lambda x: x["price"])
    accs.sort(key=lambda x: x["price"])

    best_outfit = None
    max_used_budget = -1

    for top in tops:
        for bottom in bottoms:
            for shoe in shoes:
                # 3-piece core outfit
                core_price = top["price"] + bottom["price"] + shoe["price"]
                if core_price <= user_budget:
                    # Try adding best accessory that fits in remaining budget
                    rem = user_budget - core_price
                    valid_acc = [a for a in accs if a["price"] <= rem]
                    
                    selected_items = [top, bottom, shoe]
                    if valid_acc:
                        # Choose accessory that utilizes budget well
                        selected_acc = max(valid_acc, key=lambda x: x["price"])
                        selected_items.append(selected_acc)

                    total_price = sum(item["price"] for item in selected_items)
                    if total_price > max_used_budget:
                        max_used_budget = total_price
                        best_outfit = {
                            "look_name": f"{style.title()} Edit",
                            "occasion": occasion.title(),
                            "products": selected_items,
                            "total": total_price,
                            "budget": user_budget,
                            "saving": user_budget - total_price
                        }

    return best_outfit
