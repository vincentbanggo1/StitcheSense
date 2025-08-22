from typing import List, Optional, Dict, Any
from datetime import datetime
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.content import (
    PageContent, PageContentCreate, PageContentUpdate,
    Asset, AssetCreate, AssetUpdate,
    Banner, BannerCreate, BannerUpdate,
    ContentType, AssetType
)
from app.core.database import mongodb

class ContentService:
    def __init__(self):
        self.database: AsyncIOMotorDatabase = None
        self.page_content_collection = None
        self.asset_collection = None
        self.banner_collection = None

    def _ensure_initialized(self):
        """Ensure collections are initialized"""
        if mongodb.database is not None and self.database is None:
            self.database = mongodb.database
            self.page_content_collection = self.database.page_content
            self.asset_collection = self.database.assets
            self.banner_collection = self.database.banners

    # Page Content Methods
    async def get_page_content(
        self, 
        page_slug: Optional[str] = None,
        section_key: Optional[str] = None,
        is_active: Optional[bool] = None
    ) -> List[PageContent]:
        """Get page content with optional filters"""
        self._ensure_initialized()
        
        filter_dict = {}
        
        if page_slug:
            filter_dict["page_slug"] = page_slug
        if section_key:
            filter_dict["section_key"] = section_key
        if is_active is not None:
            filter_dict["is_active"] = is_active
            
        cursor = self.page_content_collection.find(filter_dict)
        content_list = await cursor.to_list(length=None)
        
        return [PageContent(**content) for content in content_list]

    async def get_page_content_by_id(self, content_id: str) -> Optional[PageContent]:
        """Get page content by ID"""
        self._ensure_initialized()
        
        if not ObjectId.is_valid(content_id):
            return None
            
        content = await self.page_content_collection.find_one({"_id": ObjectId(content_id)})
        
        if content:
            return PageContent(**content)
        return None

    async def get_content_by_key(self, page_slug: str, section_key: str) -> Optional[PageContent]:
        """Get specific content by page slug and section key"""
        self._ensure_initialized()
        
        content = await self.page_content_collection.find_one({
            "page_slug": page_slug,
            "section_key": section_key,
            "is_active": True
        })
        
        if content:
            return PageContent(**content)
        return None

    async def create_page_content(self, content_data: PageContentCreate) -> PageContent:
        """Create new page content"""
        self._ensure_initialized()
        
        # Check if content with same page_slug and section_key already exists
        existing = await self.page_content_collection.find_one({
            "page_slug": content_data.page_slug,
            "section_key": content_data.section_key
        })
        
        if existing:
            raise ValueError(f"Content with page_slug '{content_data.page_slug}' and section_key '{content_data.section_key}' already exists")
        
        content_dict = content_data.model_dump()
        content_dict["created_at"] = datetime.utcnow()
        content_dict["updated_at"] = datetime.utcnow()
        
        result = await self.page_content_collection.insert_one(content_dict)
        
        created_content = await self.page_content_collection.find_one({"_id": result.inserted_id})
        return PageContent(**created_content)

    async def update_page_content(self, content_id: str, update_data: PageContentUpdate) -> Optional[PageContent]:
        """Update page content"""
        if not ObjectId.is_valid(content_id):
            return None
            
        update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
        
        if not update_dict:
            return await self.get_page_content_by_id(content_id)
            
        update_dict["updated_at"] = datetime.utcnow()
        
        result = await self.page_content_collection.update_one(
            {"_id": ObjectId(content_id)},
            {"$set": update_dict}
        )
        
        if result.modified_count:
            return await self.get_page_content_by_id(content_id)
        return None

    async def delete_page_content(self, content_id: str) -> bool:
        """Delete page content"""
        if not ObjectId.is_valid(content_id):
            return False
            
        result = await self.page_content_collection.delete_one({"_id": ObjectId(content_id)})
        return result.deleted_count > 0

    # Asset Methods
    async def get_assets(
        self,
        asset_type: Optional[AssetType] = None,
        tags: Optional[List[str]] = None,
        is_active: Optional[bool] = None
    ) -> List[Asset]:
        """Get assets with optional filters"""
        filter_dict = {}
        
        if asset_type:
            filter_dict["type"] = asset_type
        if tags:
            filter_dict["tags"] = {"$in": tags}
        if is_active is not None:
            filter_dict["is_active"] = is_active
            
        cursor = self.asset_collection.find(filter_dict)
        asset_list = await cursor.to_list(length=None)
        
        return [Asset(**asset) for asset in asset_list]

    async def get_asset_by_id(self, asset_id: str) -> Optional[Asset]:
        """Get asset by ID"""
        if not ObjectId.is_valid(asset_id):
            return None
            
        asset = await self.asset_collection.find_one({"_id": ObjectId(asset_id)})
        
        if asset:
            return Asset(**asset)
        return None

    async def create_asset(self, asset_data: AssetCreate) -> Asset:
        """Create new asset"""
        asset_dict = asset_data.model_dump()
        asset_dict["created_at"] = datetime.utcnow()
        asset_dict["updated_at"] = datetime.utcnow()
        
        result = await self.asset_collection.insert_one(asset_dict)
        
        created_asset = await self.asset_collection.find_one({"_id": result.inserted_id})
        return Asset(**created_asset)

    async def update_asset(self, asset_id: str, update_data: AssetUpdate) -> Optional[Asset]:
        """Update asset"""
        if not ObjectId.is_valid(asset_id):
            return None
            
        update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
        
        if not update_dict:
            return await self.get_asset_by_id(asset_id)
            
        update_dict["updated_at"] = datetime.utcnow()
        
        result = await self.asset_collection.update_one(
            {"_id": ObjectId(asset_id)},
            {"$set": update_dict}
        )
        
        if result.modified_count:
            return await self.get_asset_by_id(asset_id)
        return None

    async def delete_asset(self, asset_id: str) -> bool:
        """Delete asset"""
        if not ObjectId.is_valid(asset_id):
            return False
            
        result = await self.asset_collection.delete_one({"_id": ObjectId(asset_id)})
        return result.deleted_count > 0

    # Banner Methods
    async def get_banners(
        self,
        target_page: Optional[str] = None,
        is_active: Optional[bool] = None,
        check_dates: bool = True
    ) -> List[Banner]:
        """Get banners with optional filters"""
        filter_dict = {}
        
        if is_active is not None:
            filter_dict["is_active"] = is_active
            
        if target_page:
            filter_dict["$or"] = [
                {"target_pages": {"$in": [target_page]}},
                {"target_pages": {"$exists": False}},
                {"target_pages": None}
            ]
            
        # Check date validity if requested
        if check_dates:
            current_time = datetime.utcnow()
            date_filter = {"$or": []}
            
            # No start date or start date is in the past
            date_filter["$or"].append({
                "$or": [
                    {"start_date": {"$exists": False}},
                    {"start_date": None},
                    {"start_date": {"$lte": current_time}}
                ]
            })
            
            # No end date or end date is in the future
            date_filter["$or"].append({
                "$or": [
                    {"end_date": {"$exists": False}},
                    {"end_date": None},
                    {"end_date": {"$gte": current_time}}
                ]
            })
            
            if filter_dict:
                filter_dict = {"$and": [filter_dict, date_filter]}
            else:
                filter_dict = date_filter
                
        cursor = self.banner_collection.find(filter_dict).sort("order", 1)
        banner_list = await cursor.to_list(length=None)
        
        return [Banner(**banner) for banner in banner_list]

    async def get_banner_by_id(self, banner_id: str) -> Optional[Banner]:
        """Get banner by ID"""
        if not ObjectId.is_valid(banner_id):
            return None
            
        banner = await self.banner_collection.find_one({"_id": ObjectId(banner_id)})
        
        if banner:
            return Banner(**banner)
        return None

    async def create_banner(self, banner_data: BannerCreate) -> Banner:
        """Create new banner"""
        banner_dict = banner_data.model_dump()
        banner_dict["created_at"] = datetime.utcnow()
        banner_dict["updated_at"] = datetime.utcnow()
        
        result = await self.banner_collection.insert_one(banner_dict)
        
        created_banner = await self.banner_collection.find_one({"_id": result.inserted_id})
        return Banner(**created_banner)

    async def update_banner(self, banner_id: str, update_data: BannerUpdate) -> Optional[Banner]:
        """Update banner"""
        if not ObjectId.is_valid(banner_id):
            return None
            
        update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
        
        if not update_dict:
            return await self.get_banner_by_id(banner_id)
            
        update_dict["updated_at"] = datetime.utcnow()
        
        result = await self.banner_collection.update_one(
            {"_id": ObjectId(banner_id)},
            {"$set": update_dict}
        )
        
        if result.modified_count:
            return await self.get_banner_by_id(banner_id)
        return None

    async def delete_banner(self, banner_id: str) -> bool:
        """Delete banner"""
        if not ObjectId.is_valid(banner_id):
            return False
            
        result = await self.banner_collection.delete_one({"_id": ObjectId(banner_id)})
        return result.deleted_count > 0

    # Utility Methods
    async def get_content_with_fallback(self, page_slug: str, section_key: str, fallback: str = "") -> str:
        """Get content with fallback value"""
        content = await self.get_content_by_key(page_slug, section_key)
        return content.content if content else fallback

    async def bulk_create_default_content(self, default_content: List[Dict[str, Any]]) -> List[PageContent]:
        """Bulk create default content for initial setup"""
        created_content = []
        
        for content_data in default_content:
            try:
                # Check if content already exists
                existing = await self.page_content_collection.find_one({
                    "page_slug": content_data["page_slug"],
                    "section_key": content_data["section_key"]
                })
                
                if not existing:
                    content_data["created_at"] = datetime.utcnow()
                    content_data["updated_at"] = datetime.utcnow()
                    
                    result = await self.page_content_collection.insert_one(content_data)
                    created = await self.page_content_collection.find_one({"_id": result.inserted_id})
                    created_content.append(PageContent(**created))
                    
            except Exception as e:
                print(f"Error creating default content: {e}")
                continue
                
        return created_content

# Create service instance
content_service = ContentService()
