from fastapi import APIRouter, HTTPException, Depends, Query, UploadFile, File
from typing import List, Optional
import os
import shutil
from datetime import datetime
import uuid

from app.models.content import (
    PageContent, PageContentCreate, PageContentUpdate, PageContentResponse, PageContentListResponse,
    Asset, AssetCreate, AssetUpdate, AssetResponse, AssetListResponse,
    Banner, BannerCreate, BannerUpdate, BannerResponse, BannerListResponse,
    ContentType, AssetType
)
from app.services.content_service import content_service
from app.core.security import get_current_admin_user
from app.models.user import User

router = APIRouter()

# Page Content Endpoints
@router.get("/page-content", response_model=PageContentListResponse)
async def get_page_content(
    page_slug: Optional[str] = Query(None, description="Filter by page slug"),
    section_key: Optional[str] = Query(None, description="Filter by section key"),
    is_active: Optional[bool] = Query(None, description="Filter by active status"),
):
    """Get page content with optional filters"""
    try:
        content_list = await content_service.get_page_content(
            page_slug=page_slug,
            section_key=section_key,
            is_active=is_active
        )
        
        return PageContentListResponse(
            success=True,
            message="Content retrieved successfully",
            data=content_list,
            total=len(content_list)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving content: {str(e)}")

@router.get("/page-content/{content_id}", response_model=PageContentResponse)
async def get_page_content_by_id(content_id: str):
    """Get page content by ID"""
    try:
        content = await content_service.get_page_content_by_id(content_id)
        
        if not content:
            raise HTTPException(status_code=404, detail="Content not found")
            
        return PageContentResponse(
            success=True,
            message="Content retrieved successfully",
            data=content
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving content: {str(e)}")

@router.get("/page-content/{page_slug}/{section_key}", response_model=PageContentResponse)
async def get_content_by_key(page_slug: str, section_key: str):
    """Get content by page slug and section key"""
    try:
        content = await content_service.get_content_by_key(page_slug, section_key)
        
        if not content:
            raise HTTPException(status_code=404, detail="Content not found")
            
        return PageContentResponse(
            success=True,
            message="Content retrieved successfully",
            data=content
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving content: {str(e)}")

@router.post("/page-content", response_model=PageContentResponse)
async def create_page_content(
    content_data: PageContentCreate,
    current_user: User = Depends(get_current_admin_user)
):
    """Create new page content (Admin only)"""
    try:
        content = await content_service.create_page_content(content_data)
        
        return PageContentResponse(
            success=True,
            message="Content created successfully",
            data=content
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error creating content: {str(e)}")

@router.put("/page-content/{content_id}", response_model=PageContentResponse)
async def update_page_content(
    content_id: str,
    update_data: PageContentUpdate,
    current_user: User = Depends(get_current_admin_user)
):
    """Update page content (Admin only)"""
    try:
        content = await content_service.update_page_content(content_id, update_data)
        
        if not content:
            raise HTTPException(status_code=404, detail="Content not found")
            
        return PageContentResponse(
            success=True,
            message="Content updated successfully",
            data=content
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error updating content: {str(e)}")

@router.delete("/page-content/{content_id}")
async def delete_page_content(
    content_id: str,
    current_user: User = Depends(get_current_admin_user)
):
    """Delete page content (Admin only)"""
    try:
        success = await content_service.delete_page_content(content_id)
        
        if not success:
            raise HTTPException(status_code=404, detail="Content not found")
            
        return {"success": True, "message": "Content deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting content: {str(e)}")

# Asset Endpoints
@router.get("/assets", response_model=AssetListResponse)
async def get_assets(
    asset_type: Optional[AssetType] = Query(None, description="Filter by asset type"),
    tags: Optional[str] = Query(None, description="Filter by tags (comma-separated)"),
    is_active: Optional[bool] = Query(None, description="Filter by active status"),
):
    """Get assets with optional filters"""
    try:
        tag_list = tags.split(",") if tags else None
        
        asset_list = await content_service.get_assets(
            asset_type=asset_type,
            tags=tag_list,
            is_active=is_active
        )
        
        return AssetListResponse(
            success=True,
            message="Assets retrieved successfully",
            data=asset_list,
            total=len(asset_list)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving assets: {str(e)}")

@router.get("/assets/{asset_id}", response_model=AssetResponse)
async def get_asset_by_id(asset_id: str):
    """Get asset by ID"""
    try:
        asset = await content_service.get_asset_by_id(asset_id)
        
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
            
        return AssetResponse(
            success=True,
            message="Asset retrieved successfully",
            data=asset
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving asset: {str(e)}")

@router.post("/assets/upload", response_model=AssetResponse)
async def upload_asset(
    file: UploadFile = File(...),
    name: Optional[str] = None,
    description: Optional[str] = None,
    alt_text: Optional[str] = None,
    tags: Optional[str] = None,
    current_user: User = Depends(get_current_admin_user)
):
    """Upload new asset (Admin only)"""
    try:
        # Validate file type
        allowed_types = {
            "image/jpeg", "image/png", "image/gif", "image/webp",
            "video/mp4", "video/webm",
            "application/pdf", "text/plain"
        }
        
        if file.content_type not in allowed_types:
            raise HTTPException(status_code=400, detail="File type not allowed")
        
        # Generate unique filename
        file_extension = os.path.splitext(file.filename)[1]
        unique_filename = f"{uuid.uuid4()}{file_extension}"
        
        # Determine asset type
        if file.content_type.startswith("image/"):
            asset_type = AssetType.IMAGE
            upload_dir = "static/images/content"
        elif file.content_type.startswith("video/"):
            asset_type = AssetType.VIDEO
            upload_dir = "static/videos/content"
        else:
            asset_type = AssetType.DOCUMENT
            upload_dir = "static/documents/content"
        
        # Create upload directory if it doesn't exist
        os.makedirs(upload_dir, exist_ok=True)
        
        # Save file
        file_path = os.path.join(upload_dir, unique_filename)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # Get file size
        file_size = os.path.getsize(file_path)
        
        # Create asset record
        asset_data = AssetCreate(
            name=name or file.filename,
            type=asset_type,
            url=f"/{file_path}",
            file_path=file_path,
            file_size=file_size,
            mime_type=file.content_type,
            alt_text=alt_text,
            description=description,
            tags=tags.split(",") if tags else []
        )
        
        asset = await content_service.create_asset(asset_data)
        
        return AssetResponse(
            success=True,
            message="Asset uploaded successfully",
            data=asset
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error uploading asset: {str(e)}")

@router.put("/assets/{asset_id}", response_model=AssetResponse)
async def update_asset(
    asset_id: str,
    update_data: AssetUpdate,
    current_user: User = Depends(get_current_admin_user)
):
    """Update asset (Admin only)"""
    try:
        asset = await content_service.update_asset(asset_id, update_data)
        
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
            
        return AssetResponse(
            success=True,
            message="Asset updated successfully",
            data=asset
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error updating asset: {str(e)}")

@router.delete("/assets/{asset_id}")
async def delete_asset(
    asset_id: str,
    current_user: User = Depends(get_current_admin_user)
):
    """Delete asset (Admin only)"""
    try:
        # Get asset details first to delete file
        asset = await content_service.get_asset_by_id(asset_id)
        
        if not asset:
            raise HTTPException(status_code=404, detail="Asset not found")
        
        # Delete from database
        success = await content_service.delete_asset(asset_id)
        
        if success:
            # Delete file from filesystem
            try:
                if os.path.exists(asset.file_path):
                    os.remove(asset.file_path)
            except Exception as e:
                print(f"Warning: Could not delete file {asset.file_path}: {e}")
        
        return {"success": True, "message": "Asset deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting asset: {str(e)}")

# Banner Endpoints
@router.get("/banners", response_model=BannerListResponse)
async def get_banners(
    target_page: Optional[str] = Query(None, description="Filter by target page"),
    is_active: Optional[bool] = Query(None, description="Filter by active status"),
    check_dates: bool = Query(True, description="Check start/end dates"),
):
    """Get banners with optional filters"""
    try:
        banner_list = await content_service.get_banners(
            target_page=target_page,
            is_active=is_active,
            check_dates=check_dates
        )
        
        return BannerListResponse(
            success=True,
            message="Banners retrieved successfully",
            data=banner_list,
            total=len(banner_list)
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving banners: {str(e)}")

@router.get("/banners/{banner_id}", response_model=BannerResponse)
async def get_banner_by_id(banner_id: str):
    """Get banner by ID"""
    try:
        banner = await content_service.get_banner_by_id(banner_id)
        
        if not banner:
            raise HTTPException(status_code=404, detail="Banner not found")
            
        return BannerResponse(
            success=True,
            message="Banner retrieved successfully",
            data=banner
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving banner: {str(e)}")

@router.post("/banners", response_model=BannerResponse)
async def create_banner(
    banner_data: BannerCreate,
    current_user: User = Depends(get_current_admin_user)
):
    """Create new banner (Admin only)"""
    try:
        banner = await content_service.create_banner(banner_data)
        
        return BannerResponse(
            success=True,
            message="Banner created successfully",
            data=banner
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error creating banner: {str(e)}")

@router.put("/banners/{banner_id}", response_model=BannerResponse)
async def update_banner(
    banner_id: str,
    update_data: BannerUpdate,
    current_user: User = Depends(get_current_admin_user)
):
    """Update banner (Admin only)"""
    try:
        banner = await content_service.update_banner(banner_id, update_data)
        
        if not banner:
            raise HTTPException(status_code=404, detail="Banner not found")
            
        return BannerResponse(
            success=True,
            message="Banner updated successfully",
            data=banner
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error updating banner: {str(e)}")

@router.delete("/banners/{banner_id}")
async def delete_banner(
    banner_id: str,
    current_user: User = Depends(get_current_admin_user)
):
    """Delete banner (Admin only)"""
    try:
        success = await content_service.delete_banner(banner_id)
        
        if not success:
            raise HTTPException(status_code=404, detail="Banner not found")
            
        return {"success": True, "message": "Banner deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting banner: {str(e)}")

# Utility Endpoints
@router.post("/initialize-default-content")
async def initialize_default_content(
    current_user: User = Depends(get_current_admin_user)
):
    """Initialize default content for pages (Admin only)"""
    try:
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
            }
        ]
        
        created_content = await content_service.bulk_create_default_content(default_content)
        
        return {
            "success": True,
            "message": f"Default content initialized successfully. Created {len(created_content)} content items.",
            "created_count": len(created_content)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error initializing default content: {str(e)}")
