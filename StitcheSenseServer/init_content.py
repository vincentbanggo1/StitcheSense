#!/usr/bin/env python3
"""
Initialize content management collections and default data
"""

import asyncio
import sys
from pathlib import Path

# Add the app directory to Python path
sys.path.append(str(Path(__file__).parent))

from app.core.database import connect_to_mongo, close_mongo_connection
from app.services.content_service import content_service

async def init_content_collections():
    """Initialize content management collections with default data"""
    print("🔄 Initializing content management collections...")
    
    try:
        # Connect to database
        await connect_to_mongo()
        print("✅ Connected to MongoDB")
        
        # Initialize content service collections
        content_service._ensure_initialized()
        print("✅ Initialized content service collections")
        
        # Default page content
        default_content = [
            {
                "page_slug": "home",
                "section_key": "hero_title",
                "content_type": "text",
                "content": "Fit and Find",
                "is_active": True
            },
            {
                "page_slug": "home",
                "section_key": "hero_subtitle",
                "content_type": "text",
                "content": "Your Own Gown!",
                "is_active": True
            },
            {
                "page_slug": "home",
                "section_key": "hero_description",
                "content_type": "text",
                "content": "Explore our curated collection of stylish gowns tailored to your unique taste.",
                "is_active": True
            },
            {
                "page_slug": "home",
                "section_key": "works_title",
                "content_type": "text",
                "content": "Explore Our Works",
                "is_active": True
            },
            {
                "page_slug": "home",
                "section_key": "featured_title",
                "content_type": "text",
                "content": "Featured Gowns",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "hero_title",
                "content_type": "text",
                "content": "Welcome to StitchSense",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "hero_subtitle",
                "content_type": "text",
                "content": "A collaboration with Jo Rubio Atelier",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "main_description",
                "content_type": "html",
                "content": "We've partnered with Jo Rubio Atelier to bring you the future of garment fitting. Our AI-powered body measurement technology ensures exceptional accuracy and 3D garment fitting, while Jo Rubio's expert craftsmanship guarantees a garment that is both beautiful and ethically made. We believe in transparency, showcasing the seamless integration of technology and artistry in every piece",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "workshop_title",
                "content_type": "text",
                "content": "OUR WORKSHOP",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "workshop_subtitle",
                "content_type": "text",
                "content": "Our ethical approach.",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "workshop_description",
                "content_type": "html",
                "content": "We collaborate with the skilled artisans at Jo Rubio Atelier, where each garment is meticulously crafted by hand. We build strong, personal relationships with the atelier's team, ensuring that every piece is created in an environment that values fair practices and exceptional quality. We believe in transparency, sharing the story behind each garment and the dedicated individuals who bring it to life",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "quality_title",
                "content_type": "text",
                "content": "OUR QUALITY",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "quality_subtitle",
                "content_type": "text",
                "content": "Designed to last.",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "quality_description",
                "content_type": "html",
                "content": "We don't chase trends. We partner with Jo Rubio Atelier to create bespoke garments that are designed to be cherished for a lifetime. By utilizing the finest materials and expert craftsmanship, we ensure that your investment in a StitchSense garment is an investment in enduring style and quality.",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "stores_title",
                "content_type": "text",
                "content": "Where are our Stores?",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "store_1_address",
                "content_type": "text",
                "content": "924 MacArthur Hwy, Meycauayan, 3020 Bulacan",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "store_2_address",
                "content_type": "text",
                "content": "Unit 4050 E Bigasan St. Palanan, Makati, Philippines, 1235",
                "is_active": True
            },
            {
                "page_slug": "about",
                "section_key": "contact_title",
                "content_type": "text",
                "content": "CONTACT US",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "hero_title",
                "content_type": "text",
                "content": "Our Gown Collections",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "hero_description",
                "content_type": "text",
                "content": "Discover our exquisite collection of custom-made gowns, perfect for every special occasion.",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "wedding_title",
                "content_type": "text",
                "content": "Wedding Gowns",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "wedding_description",
                "content_type": "text",
                "content": "Beautiful wedding dresses designed to make your special day unforgettable. From classic elegance to modern sophistication.",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "debut_title",
                "content_type": "text",
                "content": "Debut Gowns",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "debut_description",
                "content_type": "text",
                "content": "Elegant gowns for debut celebrations that capture the magic of coming-of-age. Perfect for your 18th birthday milestone.",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "modern_title",
                "content_type": "text",
                "content": "Modern Gowns",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "modern_description",
                "content_type": "text",
                "content": "Contemporary designs for modern occasions. Sleek, stylish, and sophisticated gowns for the fashion-forward woman.",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "cta_title",
                "content_type": "text",
                "content": "Ready for Your Perfect Fit?",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "cta_description",
                "content_type": "text",
                "content": "Experience our revolutionary AI body measurement technology for the most accurate fit.",
                "is_active": True
            },
            {
                "page_slug": "gowns",
                "section_key": "cta_button_text",
                "content_type": "text",
                "content": "Try AI Measurement",
                "is_active": True
            }
        ]
        
        # Create default content
        created_content = await content_service.bulk_create_default_content(default_content)
        print(f"✅ Created {len(created_content)} default content items")
        
        # Create indexes for better performance
        await content_service.page_content_collection.create_index([("page_slug", 1), ("section_key", 1)], unique=True)
        await content_service.page_content_collection.create_index([("page_slug", 1), ("is_active", 1)])
        await content_service.asset_collection.create_index([("type", 1), ("is_active", 1)])
        await content_service.asset_collection.create_index([("tags", 1)])
        await content_service.banner_collection.create_index([("is_active", 1), ("order", 1)])
        await content_service.banner_collection.create_index([("target_pages", 1)])
        print("✅ Created database indexes")
        
        print("🎉 Content management initialization completed successfully!")
        
    except Exception as e:
        print(f"❌ Error during initialization: {e}")
        raise
    finally:
        await close_mongo_connection()

if __name__ == "__main__":
    asyncio.run(init_content_collections())
