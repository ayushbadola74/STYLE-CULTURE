from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from typing import Dict, Any, List, Optional
import uvicorn
import uuid
import datetime

from database.seed_data import SEED_PRODUCTS
from utils.budget_optimizer import optimize_outfit_budget
from ai.gemini_stylist import analyze_user_style_and_photo

app = FastAPI(
    title="STYLECULTURE API",
    description="AI-Powered Personalized Fashion Styling Platform API",
    version="1.0.0"
)

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage for demonstration / prototype database
DB_USERS = {}
DB_PROFILES = {}
DB_PRODUCTS = SEED_PRODUCTS
DB_SAVED_OUTFITS = []
DB_FAVORITES = []

@app.get("/")
def read_root():
    return {
        "status": "online",
        "brand": "STYLECULTURE",
        "tagline": "Style that fits you. And your budget.",
        "version": "1.0.0"
    }

# Auth Routes
@app.post("/api/auth/register")
def register_user(payload: Dict[str, Any] = Body(...)):
    email = payload.get("email")
    password = payload.get("password")
    name = payload.get("name", "Fashion Enthusiast")
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password required")
    
    user_id = f"user_{len(DB_USERS) + 1}"
    user = {
        "user_id": user_id,
        "name": name,
        "email": email,
        "created_at": datetime.datetime.now().isoformat()
    }
    DB_USERS[email] = user
    return {"message": "User registered successfully", "user": user, "token": f"jwt_token_{user_id}"}

@app.post("/api/auth/login")
def login_user(payload: Dict[str, Any] = Body(...)):
    email = payload.get("email")
    user = DB_USERS.get(email)
    if not user:
        # Default mock user for capstone demo
        user = {
            "user_id": "user_capstone_demo",
            "name": "Alex Sharma",
            "email": email or "alex@styleculture.in",
            "created_at": datetime.datetime.now().isoformat()
        }
    return {"message": "Login successful", "user": user, "token": f"jwt_token_{user['user_id']}"}

# Profile Routes
@app.get("/api/profile")
def get_profile(user_id: str = "user_capstone_demo"):
    profile = DB_PROFILES.get(user_id, {
        "user_id": user_id,
        "name": "Alex Sharma",
        "height": 175,
        "body_shape": "Athletic",
        "skin_tone": "Wheatish",
        "size": "M",
        "preferred_style": "Smart Casual",
        "photo_url": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop"
    })
    return profile

@app.post("/api/upload-photo")
def upload_photo(payload: Dict[str, Any] = Body(...)):
    photo_url = payload.get("photo_url", "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop")
    return {"message": "Photo uploaded to Cloudinary successfully", "photo_url": photo_url}

# Products Routes
@app.get("/api/products")
def get_products(category: Optional[str] = None, max_price: Optional[float] = None, style: Optional[str] = None):
    results = DB_PRODUCTS
    if category and category != "VIEW ALL":
        results = [p for p in results if p.get("category").lower() == category.lower()]
    if max_price:
        results = [p for p in results if p.get("price") <= max_price]
    if style:
        results = [p for p in results if p.get("style").lower() == style.lower()]
    return results

@app.get("/api/products/{product_id}")
def get_product_detail(product_id: str):
    product = next((p for p in DB_PRODUCTS if p["product_id"] == product_id or p.get("id") == product_id), None)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product

# AI Recommendation Route
@app.post("/api/style/recommend")
def recommend_style(payload: Dict[str, Any] = Body(...)):
    budget = float(payload.get("budget", 5000))
    gender = payload.get("gender", "Men")
    style = payload.get("style", "Smart Casual")
    occasion = payload.get("occasion", "Dinner")

    # 1. AI Analysis
    ai_insights = analyze_user_style_and_photo(payload, payload.get("photo_url"))

    # 2. Filter Products Database
    available_products = DB_PRODUCTS

    # 3. Run Budget Optimizer Engine
    outfit = optimize_outfit_budget(available_products, budget, style, occasion)

    if not outfit:
        raise HTTPException(
            status_code=400,
            detail=f"We couldn't create a complete look under ₹{budget:,.0f}. Try increasing your budget slightly."
        )

    outfit["ai_insights"] = ai_insights
    outfit["created_at"] = datetime.datetime.now().isoformat()
    outfit["outfit_id"] = f"outfit_{uuid.uuid4().hex[:8]}"

    return outfit

# Saved Outfits Routes
@app.post("/api/outfits/save")
def save_outfit(outfit: Dict[str, Any] = Body(...)):
    DB_SAVED_OUTFITS.append(outfit)
    return {"message": "Outfit saved to profile successfully", "outfit_id": outfit.get("outfit_id")}

@app.get("/api/outfits/saved")
def get_saved_outfits():
    return DB_SAVED_OUTFITS

# Favorites Routes
@app.post("/api/favorites")
def add_favorite(product: Dict[str, Any] = Body(...)):
    if not any(f.get("product_id") == product.get("product_id") for f in DB_FAVORITES):
        DB_FAVORITES.append(product)
    return {"message": "Added to favorites", "favorites": DB_FAVORITES}

@app.get("/api/favorites")
def get_favorites():
    return DB_FAVORITES

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
