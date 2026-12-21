import os
import json
from typing import Dict, Any

def analyze_user_style_and_photo(user_data: Dict[str, Any], photo_url: str = None) -> Dict[str, Any]:
    """
    Analyzes user preferences & uploaded photo using Google Gemini API or fallback rules engine.
    """
    gemini_key = os.getenv("GEMINI_API_KEY")
    
    if gemini_key:
        try:
            import google.generativeai as genai
            genai.configure(api_key=gemini_key)
            model = genai.GenerativeModel('gemini-1.5-flash')
            prompt = f"""
            Act as STYLECULTURE Senior AI Fashion Stylist.
            Analyze profile:
            - Gender: {user_data.get('gender')}
            - Height: {user_data.get('height')} cm
            - Body Shape: {user_data.get('body_shape')}
            - Skin Tone: {user_data.get('skin_tone')}
            - Preferred Style: {user_data.get('style')}
            - Occasion: {user_data.get('occasion')}
            - Budget: ₹{user_data.get('budget')}

            Return a valid JSON object with:
            - recommended_colors: list of strings
            - recommended_top_style: string
            - recommended_bottom_style: string
            - recommended_footwear_style: string
            - styling_advice: string
            """
            response = model.generate_content(prompt)
            # Try parsing json from Gemini response
            parsed = json.loads(response.text.strip('`json\n'))
            return parsed
        except Exception as e:
            print(f"Gemini API fallback triggered: {e}")

    # Fallback Heuristic AI engine
    gender = user_data.get("gender", "Men")
    body_shape = user_data.get("body_shape", "Athletic")
    skin_tone = user_data.get("skin_tone", "Wheatish")
    style = user_data.get("style", "Smart Casual")
    occasion = user_data.get("occasion", "Dinner")

    colors = ["Black", "Off-White", "Charcoal"] if skin_tone in ["Wheatish", "Medium", "Fair"] else ["Beige", "Ivory", "Olive"]
    
    return {
        "recommended_colors": colors,
        "recommended_top_style": "Oversized Shirt" if style == "Smart Casual" else "Structured Tee",
        "recommended_bottom_style": "Straight Fit Jeans" if style == "Casual" else "Tailored Pleated Trousers",
        "recommended_footwear_style": "Minimal White Sneakers" if occasion in ["Dinner", "Casual", "College"] else "Penny Loafers",
        "styling_advice": f"For an {body_shape.lower()} build with {skin_tone.lower()} tone, structured monochrome contrast elevates your silhouette seamlessly for {occasion.lower()}."
    }
