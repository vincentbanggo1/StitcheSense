import { useState, useEffect } from "react";

// Types for content management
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

const API_BASE_URL = "http://localhost:8000/api";

// Content Service
class ContentService {
  private static instance: ContentService;

  static getInstance(): ContentService {
    if (!ContentService.instance) {
      ContentService.instance = new ContentService();
    }
    return ContentService.instance;
  }

  // Transform MongoDB _id to id for frontend compatibility
  private transformResponse<T extends { _id?: string; id?: string }>(
    data: T | T[]
  ): T | T[] {
    if (Array.isArray(data)) {
      return data.map((item) => {
        const { _id, ...rest } = item;
        return {
          ...rest,
          id: _id || item.id,
        } as T;
      });
    } else {
      const { _id, ...rest } = data;
      return {
        ...rest,
        id: _id || data.id,
      } as T;
    }
  }

  private async fetchWithAuth(url: string, options: RequestInit = {}) {
    const token = localStorage.getItem("access_token");
    const headers = {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    };

    const response = await fetch(`${API_BASE_URL}${url}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  // Page Content Methods
  async getPageContent(
    pageSlug?: string,
    sectionKey?: string,
    isActive?: boolean
  ): Promise<PageContent[]> {
    const params = new URLSearchParams();
    if (pageSlug) params.append("page_slug", pageSlug);
    if (sectionKey) params.append("section_key", sectionKey);
    if (isActive !== undefined) params.append("is_active", String(isActive));

    const response = await this.fetchWithAuth(
      `/content/page-content?${params}`
    );
    return this.transformResponse(response.data) as PageContent[];
  }

  async getContentByKey(
    pageSlug: string,
    sectionKey: string
  ): Promise<PageContent | null> {
    try {
      const response = await this.fetchWithAuth(
        `/content/page-content/${pageSlug}/${sectionKey}`
      );
      return this.transformResponse(response.data) as PageContent;
    } catch (error) {
      console.error("Error fetching content:", error);
      return null;
    }
  }

  async createPageContent(
    content: Omit<PageContent, "id" | "created_at" | "updated_at">
  ): Promise<PageContent> {
    const response = await this.fetchWithAuth("/content/page-content", {
      method: "POST",
      body: JSON.stringify(content),
    });
    return this.transformResponse(response.data) as PageContent;
  }

  async updatePageContent(
    id: string,
    updates: Partial<PageContent>
  ): Promise<PageContent> {
    const response = await this.fetchWithAuth(`/content/page-content/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    return this.transformResponse(response.data) as PageContent;
  }

  async deletePageContent(id: string): Promise<void> {
    await this.fetchWithAuth(`/content/page-content/${id}`, {
      method: "DELETE",
    });
  }

  // Banner Methods
  async getBanners(targetPage?: string, isActive?: boolean): Promise<Banner[]> {
    const params = new URLSearchParams();
    if (targetPage) params.append("target_page", targetPage);
    if (isActive !== undefined) params.append("is_active", String(isActive));

    const response = await this.fetchWithAuth(`/content/banners?${params}`);
    return this.transformResponse(response.data) as Banner[];
  }

  async createBanner(
    banner: Omit<Banner, "id" | "created_at" | "updated_at">
  ): Promise<Banner> {
    const response = await this.fetchWithAuth("/content/banners", {
      method: "POST",
      body: JSON.stringify(banner),
    });
    return this.transformResponse(response.data) as Banner;
  }

  async updateBanner(id: string, updates: Partial<Banner>): Promise<Banner> {
    const response = await this.fetchWithAuth(`/content/banners/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    return this.transformResponse(response.data) as Banner;
  }

  async deleteBanner(id: string): Promise<void> {
    await this.fetchWithAuth(`/content/banners/${id}`, {
      method: "DELETE",
    });
  }

  // Asset Methods
  async getAssets(
    type?: string,
    tags?: string[],
    isActive?: boolean
  ): Promise<Asset[]> {
    const params = new URLSearchParams();
    if (type) params.append("asset_type", type);
    if (tags && tags.length > 0) params.append("tags", tags.join(","));
    if (isActive !== undefined) params.append("is_active", String(isActive));

    const response = await this.fetchWithAuth(`/content/assets?${params}`);
    return this.transformResponse(response.data) as Asset[];
  }

  async uploadAsset(
    file: File,
    metadata: {
      name?: string;
      description?: string;
      alt_text?: string;
      tags?: string[];
    }
  ): Promise<Asset> {
    const formData = new FormData();
    formData.append("file", file);
    if (metadata.name) formData.append("name", metadata.name);
    if (metadata.description)
      formData.append("description", metadata.description);
    if (metadata.alt_text) formData.append("alt_text", metadata.alt_text);
    if (metadata.tags && metadata.tags.length > 0)
      formData.append("tags", metadata.tags.join(","));

    const token = localStorage.getItem("access_token");
    const response = await fetch(`${API_BASE_URL}/content/assets/upload`, {
      method: "POST",
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    return result.data;
  }

  // Helper method to get content with fallback
  async getContentWithFallback(
    pageSlug: string,
    sectionKey: string,
    fallback: string
  ): Promise<string> {
    try {
      const content = await this.getContentByKey(pageSlug, sectionKey);
      return content?.content || fallback;
    } catch (error) {
      console.error("Error fetching content:", error);
      return fallback;
    }
  }
}

export const contentService = ContentService.getInstance();

// Custom hooks for content management
export const usePageContent = (pageSlug: string) => {
  const [content, setContent] = useState<PageContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchContent = async () => {
      try {
        setLoading(true);
        const pageContent = await contentService.getPageContent(
          pageSlug,
          undefined,
          true
        );
        setContent(pageContent);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load content");
        console.error("Error fetching page content:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchContent();
  }, [pageSlug]);

  const getContentByKey = (sectionKey: string, fallback = "") => {
    const contentItem = content.find((item) => item.section_key === sectionKey);
    return contentItem?.content || fallback;
  };

  const refreshContent = async () => {
    try {
      setLoading(true);
      const pageContent = await contentService.getPageContent(
        pageSlug,
        undefined,
        true
      );
      setContent(pageContent);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to refresh content"
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    content,
    loading,
    error,
    getContentByKey,
    refreshContent,
  };
};

export const useBanners = (targetPage?: string) => {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchBanners = async () => {
      try {
        setLoading(true);
        const pageBanners = await contentService.getBanners(targetPage, true);
        setBanners(pageBanners);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load banners");
        console.error("Error fetching banners:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchBanners();
  }, [targetPage]);

  return {
    banners,
    loading,
    error,
  };
};

export const useContentWithFallback = (
  pageSlug: string,
  sectionKey: string,
  fallback: string
) => {
  const [content, setContent] = useState(fallback);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchContent = async () => {
      try {
        setLoading(true);
        const contentText = await contentService.getContentWithFallback(
          pageSlug,
          sectionKey,
          fallback
        );
        setContent(contentText);
      } catch (err) {
        console.error("Error fetching content:", err);
        setContent(fallback);
      } finally {
        setLoading(false);
      }
    };

    fetchContent();
  }, [pageSlug, sectionKey, fallback]);

  return {
    content,
    loading,
  };
};
