// Content management service for dynamic page content
export interface PageContent {
  id: string;
  page_slug: string;
  section_key: string;
  content_type: "text" | "html" | "image" | "json";
  content: string;
  meta_data?: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Asset {
  id: string;
  name: string;
  type: "image" | "video" | "document";
  url: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  alt_text?: string;
  description?: string;
  tags: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Banner {
  id: string;
  title: string;
  content: string;
  image_url?: string;
  link_url?: string;
  link_text?: string;
  order: number;
  is_active: boolean;
  start_date?: string;
  end_date?: string;
  target_pages?: string[];
  created_at: string;
  updated_at: string;
}

class ContentService {
  private static instance: ContentService;

  // Mock data for demonstration - in real implementation, this would come from API
  private mockPageContent: PageContent[] = [
    {
      id: "1",
      page_slug: "home",
      section_key: "hero_title",
      content_type: "text",
      content: "Fit and Find",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "2",
      page_slug: "home",
      section_key: "hero_subtitle",
      content_type: "text",
      content: "Your Own Gown!",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "3",
      page_slug: "home",
      section_key: "hero_description",
      content_type: "text",
      content:
        "Explore our curated collection of stylish gowns tailored to your unique taste.",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "4",
      page_slug: "home",
      section_key: "works_title",
      content_type: "text",
      content: "Explore Our Works",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "5",
      page_slug: "about",
      section_key: "hero_title",
      content_type: "text",
      content: "Welcome to StitchSense",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "6",
      page_slug: "about",
      section_key: "hero_subtitle",
      content_type: "text",
      content: "A collaboration with Jo Rubio Atelier",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "7",
      page_slug: "about",
      section_key: "main_description",
      content_type: "html",
      content: `We've partnered with Jo Rubio Atelier to bring you the future of garment fitting.
        Our AI-powered body measurement technology ensures exceptional accuracy and 3D garment 
        fitting, while Jo Rubio's expert craftsmanship guarantees a garment that is both beautiful 
        and ethically made. We believe in transparency, 
        showcasing the seamless integration of technology and artistry in every piece`,
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "8",
      page_slug: "gowns",
      section_key: "hero_title",
      content_type: "text",
      content: "Our Gown Collections",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "9",
      page_slug: "gowns",
      section_key: "hero_description",
      content_type: "text",
      content:
        "Discover our exquisite collection of custom-made gowns, perfect for every special occasion.",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "10",
      page_slug: "gowns",
      section_key: "cta_title",
      content_type: "text",
      content: "Ready for Your Perfect Fit?",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "11",
      page_slug: "gowns",
      section_key: "cta_description",
      content_type: "text",
      content:
        "Experience our revolutionary AI body measurement technology for the most accurate fit.",
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
  ];

  private mockAssets: Asset[] = [
    {
      id: "1",
      name: "hero-image.png",
      type: "image",
      url: "/assets/Gown-imgs/images/image.png",
      file_path: "/assets/Gown-imgs/images/image.png",
      file_size: 2048000,
      mime_type: "image/png",
      alt_text: "Hero model wearing elegant gown",
      description: "Main hero image for home page",
      tags: ["hero", "home", "gown"],
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
    {
      id: "2",
      name: "gallery-1.png",
      type: "image",
      url: "/assets/Gown-imgs/images/image1.png",
      file_path: "/assets/Gown-imgs/images/image1.png",
      file_size: 1536000,
      mime_type: "image/png",
      alt_text: "Gallery image 1",
      description: "Gallery showcase image 1",
      tags: ["gallery", "home", "showcase"],
      is_active: true,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    },
  ];

  private mockBanners: Banner[] = [
    {
      id: "1",
      title: "Summer Sale 2024",
      content: "Get 30% off all wedding gowns this summer! Limited time offer.",
      image_url: "",
      link_url: "/gowns/wedding",
      link_text: "Shop Now",
      order: 1,
      is_active: true,
      target_pages: ["home", "gowns"],
      created_at: "2024-06-01T00:00:00Z",
      updated_at: "2024-06-01T00:00:00Z",
    },
  ];

  static getInstance(): ContentService {
    if (!ContentService.instance) {
      ContentService.instance = new ContentService();
    }
    return ContentService.instance;
  }

  // Page Content Methods
  async getPageContent(pageSlug: string): Promise<PageContent[]> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return this.mockPageContent.filter(
      (content) => content.page_slug === pageSlug && content.is_active
    );
  }

  async getAllPageContent(): Promise<PageContent[]> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return this.mockPageContent;
  }

  async getPageContentByKey(
    pageSlug: string,
    sectionKey: string
  ): Promise<PageContent | null> {
    const content = await this.getPageContent(pageSlug);
    return content.find((item) => item.section_key === sectionKey) || null;
  }

  async updatePageContent(
    id: string,
    updates: Partial<PageContent>
  ): Promise<PageContent> {
    const index = this.mockPageContent.findIndex(
      (content) => content.id === id
    );
    if (index !== -1) {
      this.mockPageContent[index] = {
        ...this.mockPageContent[index],
        ...updates,
        updated_at: new Date().toISOString(),
      };
      return this.mockPageContent[index];
    }
    throw new Error("Content not found");
  }

  async createPageContent(
    content: Omit<PageContent, "id" | "created_at" | "updated_at">
  ): Promise<PageContent> {
    const newContent: PageContent = {
      ...content,
      id: Date.now().toString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.mockPageContent.push(newContent);
    return newContent;
  }

  async deletePageContent(id: string): Promise<void> {
    const index = this.mockPageContent.findIndex(
      (content) => content.id === id
    );
    if (index !== -1) {
      this.mockPageContent.splice(index, 1);
    } else {
      throw new Error("Content not found");
    }
  }

  // Asset Methods
  async getAssets(type?: Asset["type"]): Promise<Asset[]> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    let assets = this.mockAssets.filter((asset) => asset.is_active);

    if (type) {
      assets = assets.filter((asset) => asset.type === type);
    }

    return assets;
  }

  async getAssetById(id: string): Promise<Asset | null> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return this.mockAssets.find((asset) => asset.id === id) || null;
  }

  async createAsset(
    asset: Omit<Asset, "id" | "created_at" | "updated_at">
  ): Promise<Asset> {
    const newAsset: Asset = {
      ...asset,
      id: Date.now().toString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.mockAssets.push(newAsset);
    return newAsset;
  }

  async updateAsset(id: string, updates: Partial<Asset>): Promise<Asset> {
    const index = this.mockAssets.findIndex((asset) => asset.id === id);
    if (index !== -1) {
      this.mockAssets[index] = {
        ...this.mockAssets[index],
        ...updates,
        updated_at: new Date().toISOString(),
      };
      return this.mockAssets[index];
    }
    throw new Error("Asset not found");
  }

  async deleteAsset(id: string): Promise<void> {
    const index = this.mockAssets.findIndex((asset) => asset.id === id);
    if (index !== -1) {
      this.mockAssets.splice(index, 1);
    } else {
      throw new Error("Asset not found");
    }
  }

  // Banner Methods
  async getBanners(targetPage?: string): Promise<Banner[]> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    let banners = this.mockBanners.filter((banner) => banner.is_active);

    if (targetPage) {
      banners = banners.filter(
        (banner) =>
          !banner.target_pages || banner.target_pages.includes(targetPage)
      );
    }

    return banners.sort((a, b) => a.order - b.order);
  }

  async createBanner(
    banner: Omit<Banner, "id" | "created_at" | "updated_at">
  ): Promise<Banner> {
    const newBanner: Banner = {
      ...banner,
      id: Date.now().toString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.mockBanners.push(newBanner);
    return newBanner;
  }

  async updateBanner(id: string, updates: Partial<Banner>): Promise<Banner> {
    const index = this.mockBanners.findIndex((banner) => banner.id === id);
    if (index !== -1) {
      this.mockBanners[index] = {
        ...this.mockBanners[index],
        ...updates,
        updated_at: new Date().toISOString(),
      };
      return this.mockBanners[index];
    }
    throw new Error("Banner not found");
  }

  async deleteBanner(id: string): Promise<void> {
    const index = this.mockBanners.findIndex((banner) => banner.id === id);
    if (index !== -1) {
      this.mockBanners.splice(index, 1);
    } else {
      throw new Error("Banner not found");
    }
  }

  // Helper method to get content with fallback
  async getContentWithFallback(
    pageSlug: string,
    sectionKey: string,
    fallback: string
  ): Promise<string> {
    try {
      const content = await this.getPageContentByKey(pageSlug, sectionKey);
      return content?.content || fallback;
    } catch (error) {
      console.error("Error fetching content:", error);
      return fallback;
    }
  }
}

export const contentService = ContentService.getInstance();
