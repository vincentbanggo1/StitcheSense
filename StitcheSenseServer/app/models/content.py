from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime
from bson import ObjectId
from enum import Enum

class PyObjectId(ObjectId):
    @classmethod
    def __get_pydantic_core_schema__(
        cls,
        _source_type: Any,
        _handler
    ):
        from pydantic_core import core_schema
        return core_schema.json_or_python_schema(
            json_schema=core_schema.str_schema(),
            python_schema=core_schema.union_schema([
                core_schema.is_instance_schema(ObjectId),
                core_schema.chain_schema([
                    core_schema.str_schema(),
                    core_schema.no_info_plain_validator_function(cls.validate),
                ])
            ]),
            serialization=core_schema.plain_serializer_function_ser_schema(
                lambda x: str(x)
            ),
        )

    @classmethod
    def validate(cls, v):
        if not ObjectId.is_valid(v):
            raise ValueError("Invalid ObjectId")
        return ObjectId(v)

    @classmethod
    def __get_validators__(cls):
        yield cls.validate

class ContentType(str, Enum):
    TEXT = "text"
    HTML = "html"
    IMAGE = "image"
    JSON = "json"

class AssetType(str, Enum):
    IMAGE = "image"
    VIDEO = "video"
    DOCUMENT = "document"

# Page Content Models
class PageContentBase(BaseModel):
    page_slug: str = Field(..., description="Page identifier (home, about, gowns, etc.)")
    section_key: str = Field(..., description="Section identifier within the page")
    content_type: ContentType = Field(..., description="Type of content")
    content: str = Field(..., description="The actual content")
    meta_data: Optional[Dict[str, Any]] = Field(default=None, description="Additional metadata")
    is_active: bool = Field(default=True, description="Whether content is active")

class PageContentCreate(PageContentBase):
    pass

class PageContentUpdate(BaseModel):
    page_slug: Optional[str] = None
    section_key: Optional[str] = None
    content_type: Optional[ContentType] = None
    content: Optional[str] = None
    meta_data: Optional[Dict[str, Any]] = None
    is_active: Optional[bool] = None

class PageContent(PageContentBase):
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True,
        json_schema_extra={
            "example": {
                "page_slug": "home",
                "section_key": "hero_title",
                "content_type": "text",
                "content": "Welcome to StitchSense",
                "meta_data": {"priority": 1},
                "is_active": True
            }
        }
    )
    
    id: Optional[PyObjectId] = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

# Asset Models
class AssetBase(BaseModel):
    name: str = Field(..., description="Asset name")
    type: AssetType = Field(..., description="Asset type")
    url: str = Field(..., description="Public URL of the asset")
    file_path: str = Field(..., description="File path on server")
    file_size: int = Field(..., description="File size in bytes")
    mime_type: str = Field(..., description="MIME type of the file")
    alt_text: Optional[str] = Field(default=None, description="Alt text for images")
    description: Optional[str] = Field(default=None, description="Asset description")
    tags: List[str] = Field(default_factory=list, description="Tags for categorization")
    is_active: bool = Field(default=True, description="Whether asset is active")

class AssetCreate(AssetBase):
    pass

class AssetUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[AssetType] = None
    url: Optional[str] = None
    file_path: Optional[str] = None
    file_size: Optional[int] = None
    mime_type: Optional[str] = None
    alt_text: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    is_active: Optional[bool] = None

class Asset(AssetBase):
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True,
        json_schema_extra={
            "example": {
                "name": "hero-image.png",
                "type": "image",
                "url": "/static/images/hero-image.png",
                "file_path": "/static/images/hero-image.png",
                "file_size": 2048000,
                "mime_type": "image/png",
                "alt_text": "Hero banner image",
                "description": "Main hero image for homepage",
                "tags": ["hero", "homepage", "banner"],
                "is_active": True
            }
        }
    )
    
    id: Optional[PyObjectId] = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

# Banner Models
class BannerBase(BaseModel):
    title: str = Field(..., description="Banner title")
    content: str = Field(..., description="Banner content/message")
    image_url: Optional[str] = Field(default=None, description="Banner image URL")
    link_url: Optional[str] = Field(default=None, description="Link URL when banner is clicked")
    link_text: Optional[str] = Field(default=None, description="Text for the link button")
    order: int = Field(default=0, description="Display order")
    is_active: bool = Field(default=True, description="Whether banner is active")
    start_date: Optional[datetime] = Field(default=None, description="Banner start date")
    end_date: Optional[datetime] = Field(default=None, description="Banner end date")
    target_pages: Optional[List[str]] = Field(default=None, description="Pages where banner should appear")

class BannerCreate(BannerBase):
    pass

class BannerUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    image_url: Optional[str] = None
    link_url: Optional[str] = None
    link_text: Optional[str] = None
    order: Optional[int] = None
    is_active: Optional[bool] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    target_pages: Optional[List[str]] = None

class Banner(BannerBase):
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True,
        json_schema_extra={
            "example": {
                "title": "Summer Sale 2024",
                "content": "Get 30% off all wedding gowns!",
                "image_url": "/static/images/summer-sale.png",
                "link_url": "/gowns/wedding",
                "link_text": "Shop Now",
                "order": 1,
                "is_active": True,
                "target_pages": ["home", "gowns"]
            }
        }
    )
    
    id: Optional[PyObjectId] = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

# Response Models
class PageContentResponse(BaseModel):
    success: bool
    message: str
    data: Optional[PageContent] = None

class PageContentListResponse(BaseModel):
    success: bool
    message: str
    data: List[PageContent]
    total: int

class AssetResponse(BaseModel):
    success: bool
    message: str
    data: Optional[Asset] = None

class AssetListResponse(BaseModel):
    success: bool
    message: str
    data: List[Asset]
    total: int

class BannerResponse(BaseModel):
    success: bool
    message: str
    data: Optional[Banner] = None

class BannerListResponse(BaseModel):
    success: bool
    message: str
    data: List[Banner]
    total: int
