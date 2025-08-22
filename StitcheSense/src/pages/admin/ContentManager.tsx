import React, { useState, useEffect, useCallback } from "react";
import Navigation from "../../components/Navigation";
import { useAuth } from "../../hooks/useAuth";
import { contentService } from "../../hooks/useContent";
import type { PageContent, Banner, Asset } from "../../hooks/useContent";
import { Navigate, Link } from "react-router";

type ContentType = "page-content" | "banners" | "assets";

const ContentManagerPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<ContentType>("page-content");
  const [pageContent, setPageContent] = useState<PageContent[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<
    PageContent | Banner | Asset | null
  >(null);
  const [showForm, setShowForm] = useState(false);

  // Form states
  const [contentForm, setContentForm] = useState({
    page_slug: "",
    section_key: "",
    content_type: "text" as "text" | "html" | "image" | "json",
    content: "",
    is_active: true,
  });

  const [bannerForm, setBannerForm] = useState({
    title: "",
    content: "",
    image_url: "",
    link_url: "",
    link_text: "",
    order: 0,
    is_active: true,
    target_pages: [] as string[],
  });

  const [assetFile, setAssetFile] = useState<File | null>(null);
  const [assetForm, setAssetForm] = useState({
    name: "",
    description: "",
    alt_text: "",
    tags: [] as string[],
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      switch (activeTab) {
        case "page-content": {
          const content = await contentService.getPageContent();
          setPageContent(content);
          break;
        }
        case "banners": {
          const bannerData = await contentService.getBanners();
          setBanners(bannerData);
          break;
        }
        case "assets": {
          const assetData = await contentService.getAssets();
          setAssets(assetData);
          break;
        }
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Redirect if not admin
  if (!isAuthenticated || user?.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  const handleEdit = (item: PageContent | Banner | Asset) => {
    setSelectedItem(item);

    if ("page_slug" in item) {
      // PageContent
      setContentForm({
        page_slug: item.page_slug,
        section_key: item.section_key,
        content_type: item.content_type,
        content: item.content,
        is_active: item.is_active,
      });
    } else if ("title" in item) {
      // Banner
      setBannerForm({
        title: item.title,
        content: item.content,
        image_url: item.image_url || "",
        link_url: item.link_url || "",
        link_text: item.link_text || "",
        order: item.order,
        is_active: item.is_active,
        target_pages: item.target_pages || [],
      });
    }

    setShowForm(true);
  };

  const handleSaveContent = async () => {
    try {
      if (selectedItem && "page_slug" in selectedItem && selectedItem.id) {
        console.log("Updating content with ID:", selectedItem.id);
        await contentService.updatePageContent(selectedItem.id, contentForm);
      } else {
        console.log("Creating new content");
        await contentService.createPageContent(contentForm);
      }
      setShowForm(false);
      setSelectedItem(null);
      fetchData();
    } catch (error) {
      console.error("Error saving content:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      alert(`Error saving content: ${errorMessage}`);
    }
  };

  const handleSaveBanner = async () => {
    try {
      if (selectedItem && "title" in selectedItem && selectedItem.id) {
        console.log("Updating banner with ID:", selectedItem.id);
        await contentService.updateBanner(selectedItem.id, bannerForm);
      } else {
        console.log("Creating new banner");
        await contentService.createBanner(bannerForm);
      }
      setShowForm(false);
      setSelectedItem(null);
      fetchData();
    } catch (error) {
      console.error("Error saving banner:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      alert(`Error saving banner: ${errorMessage}`);
    }
  };

  const handleUploadAsset = async () => {
    if (!assetFile) return;

    try {
      await contentService.uploadAsset(assetFile, assetForm);
      setAssetFile(null);
      setAssetForm({ name: "", description: "", alt_text: "", tags: [] });
      setShowForm(false);
      fetchData();
    } catch (error) {
      console.error("Error uploading asset:", error);
    }
  };

  const handleDelete = async (item: PageContent | Banner | Asset) => {
    if (!confirm("Are you sure you want to delete this item?")) return;

    try {
      if ("page_slug" in item) {
        await contentService.deletePageContent(item.id);
      } else if ("title" in item) {
        await contentService.deleteBanner(item.id);
      }
      fetchData();
    } catch (error) {
      console.error("Error deleting item:", error);
    }
  };

  const resetForms = () => {
    setContentForm({
      page_slug: "",
      section_key: "",
      content_type: "text",
      content: "",
      is_active: true,
    });
    setBannerForm({
      title: "",
      content: "",
      image_url: "",
      link_url: "",
      link_text: "",
      order: 0,
      is_active: true,
      target_pages: [],
    });
    setAssetForm({ name: "", description: "", alt_text: "", tags: [] });
    setAssetFile(null);
    setSelectedItem(null);
    setShowForm(false);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Content Manager
              </h1>
              <p className="mt-2 text-sm text-gray-600">
                Manage page content, banners, and assets for your website
              </p>
            </div>
            <Link
              to="/admin"
              className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600 transition-colors"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="flex">
            {/* Sidebar */}
            <div className="w-1/4 bg-gray-100 rounded-l-lg p-6">
              <nav className="space-y-2">
                <button
                  onClick={() => {
                    setActiveTab("page-content");
                    setShowForm(false);
                  }}
                  className={`w-full text-left p-3 rounded-lg transition-colors ${
                    activeTab === "page-content"
                      ? "bg-blue-500 text-white"
                      : "hover:bg-gray-200"
                  }`}
                >
                  <div className="flex items-center">
                    <svg
                      className="w-5 h-5 mr-3"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    Page Content
                  </div>
                </button>
                <button
                  onClick={() => {
                    setActiveTab("banners");
                    setShowForm(false);
                  }}
                  className={`w-full text-left p-3 rounded-lg transition-colors ${
                    activeTab === "banners"
                      ? "bg-blue-500 text-white"
                      : "hover:bg-gray-200"
                  }`}
                >
                  <div className="flex items-center">
                    <svg
                      className="w-5 h-5 mr-3"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V6a2 2 0 00-2-2"
                      />
                    </svg>
                    Banners
                  </div>
                </button>
                <button
                  onClick={() => {
                    setActiveTab("assets");
                    setShowForm(false);
                  }}
                  className={`w-full text-left p-3 rounded-lg transition-colors ${
                    activeTab === "assets"
                      ? "bg-blue-500 text-white"
                      : "hover:bg-gray-200"
                  }`}
                >
                  <div className="flex items-center">
                    <svg
                      className="w-5 h-5 mr-3"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    Assets
                  </div>
                </button>
              </nav>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col">
              {/* Tab Header */}
              <div className="p-6 border-b flex justify-between items-center">
                <h3 className="text-xl font-semibold capitalize">
                  {activeTab.replace("-", " ")}
                </h3>
                <button
                  onClick={() => {
                    resetForms();
                    setShowForm(true);
                  }}
                  className="bg-green-500 text-white px-4 py-2 rounded-lg hover:bg-green-600 transition-colors"
                >
                  Add New
                </button>
              </div>

              {/* Content Area */}
              <div className="flex-1 p-6">
                {!showForm ? (
                  // List View
                  <div className="space-y-4">
                    {loading ? (
                      <div className="text-center py-8">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
                        <p className="mt-4 text-gray-600">Loading...</p>
                      </div>
                    ) : (
                      <>
                        {activeTab === "page-content" &&
                          pageContent.map((item) => (
                            <div
                              key={item.id}
                              className="border rounded-lg p-4 flex justify-between items-center hover:bg-gray-50"
                            >
                              <div className="flex-1">
                                <h4 className="font-semibold text-lg">
                                  {item.page_slug} - {item.section_key}
                                </h4>
                                <p className="text-gray-600 truncate max-w-2xl">
                                  {item.content}
                                </p>
                                <div className="flex items-center mt-2 space-x-4">
                                  <span
                                    className={`text-xs px-2 py-1 rounded-full ${
                                      item.is_active
                                        ? "bg-green-100 text-green-800"
                                        : "bg-red-100 text-red-800"
                                    }`}
                                  >
                                    {item.is_active ? "Active" : "Inactive"}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    Type: {item.content_type}
                                  </span>
                                </div>
                              </div>
                              <div className="flex space-x-2 ml-4">
                                <button
                                  onClick={() => handleEdit(item)}
                                  className="bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600 transition-colors"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDelete(item)}
                                  className="bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 transition-colors"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))}

                        {activeTab === "banners" &&
                          banners.map((item) => (
                            <div
                              key={item.id}
                              className="border rounded-lg p-4 flex justify-between items-center hover:bg-gray-50"
                            >
                              <div className="flex-1">
                                <h4 className="font-semibold text-lg">
                                  {item.title}
                                </h4>
                                <p className="text-gray-600 truncate max-w-2xl">
                                  {item.content}
                                </p>
                                <div className="flex items-center mt-2 space-x-4">
                                  <span
                                    className={`text-xs px-2 py-1 rounded-full ${
                                      item.is_active
                                        ? "bg-green-100 text-green-800"
                                        : "bg-red-100 text-red-800"
                                    }`}
                                  >
                                    {item.is_active ? "Active" : "Inactive"}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    Order: {item.order}
                                  </span>
                                </div>
                              </div>
                              <div className="flex space-x-2 ml-4">
                                <button
                                  onClick={() => handleEdit(item)}
                                  className="bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600 transition-colors"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDelete(item)}
                                  className="bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 transition-colors"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))}

                        {activeTab === "assets" &&
                          assets.map((item) => (
                            <div
                              key={item.id}
                              className="border rounded-lg p-4 flex justify-between items-center hover:bg-gray-50"
                            >
                              <div className="flex items-center space-x-4 flex-1">
                                {item.type === "image" && (
                                  <img
                                    src={item.url}
                                    alt={item.name}
                                    className="w-16 h-16 object-cover rounded"
                                  />
                                )}
                                <div className="flex-1">
                                  <h4 className="font-semibold text-lg">
                                    {item.name}
                                  </h4>
                                  <p className="text-gray-600 text-sm">
                                    {item.type} -{" "}
                                    {(item.file_size / 1024).toFixed(1)} KB
                                  </p>
                                  <div className="flex items-center mt-2 space-x-4">
                                    <span
                                      className={`text-xs px-2 py-1 rounded-full ${
                                        item.is_active
                                          ? "bg-green-100 text-green-800"
                                          : "bg-red-100 text-red-800"
                                      }`}
                                    >
                                      {item.is_active ? "Active" : "Inactive"}
                                    </span>
                                    {item.tags.length > 0 && (
                                      <span className="text-xs text-gray-500">
                                        Tags: {item.tags.join(", ")}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex space-x-2 ml-4">
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="bg-gray-500 text-white px-3 py-1 rounded hover:bg-gray-600 transition-colors"
                                >
                                  View
                                </a>
                              </div>
                            </div>
                          ))}

                        {((activeTab === "page-content" &&
                          pageContent.length === 0) ||
                          (activeTab === "banners" && banners.length === 0) ||
                          (activeTab === "assets" && assets.length === 0)) && (
                          <div className="text-center py-12">
                            <div className="text-gray-400 text-lg">
                              No {activeTab.replace("-", " ")} found
                            </div>
                            <p className="text-gray-500 mt-2">
                              Click "Add New" to create your first item.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  // Form View
                  <div className="max-w-2xl">
                    {activeTab === "page-content" && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-semibold">
                          {selectedItem ? "Edit" : "Add"} Page Content
                        </h4>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Page Slug
                          </label>
                          <select
                            value={contentForm.page_slug}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                page_slug: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          >
                            <option value="">Select Page</option>
                            <option value="home">Home</option>
                            <option value="about">About</option>
                            <option value="gowns">Gowns</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Section Key
                          </label>
                          <input
                            type="text"
                            value={contentForm.section_key}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                section_key: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="e.g., hero_title, about_description"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Content Type
                          </label>
                          <select
                            value={contentForm.content_type}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                content_type: e.target.value as
                                  | "text"
                                  | "html"
                                  | "image"
                                  | "json",
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          >
                            <option value="text">Text</option>
                            <option value="html">HTML</option>
                            <option value="image">Image URL</option>
                            <option value="json">JSON</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Content
                          </label>
                          <textarea
                            value={contentForm.content}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                content: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg h-32 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Enter content..."
                          />
                        </div>

                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            checked={contentForm.is_active}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                is_active: e.target.checked,
                              })
                            }
                            className="mr-3 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label className="text-sm font-medium text-gray-700">
                            Active
                          </label>
                        </div>

                        <div className="flex space-x-4">
                          <button
                            onClick={handleSaveContent}
                            className="bg-blue-500 text-white px-6 py-2 rounded-lg hover:bg-blue-600 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            onClick={resetForms}
                            className="bg-gray-500 text-white px-6 py-2 rounded-lg hover:bg-gray-600 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {activeTab === "banners" && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-semibold">
                          {selectedItem ? "Edit" : "Add"} Banner
                        </h4>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Title
                          </label>
                          <input
                            type="text"
                            value={bannerForm.title}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                title: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Content
                          </label>
                          <textarea
                            value={bannerForm.content}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                content: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg h-24 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Image URL
                          </label>
                          <input
                            type="url"
                            value={bannerForm.image_url}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                image_url: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Link URL
                          </label>
                          <input
                            type="url"
                            value={bannerForm.link_url}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                link_url: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Link Text
                          </label>
                          <input
                            type="text"
                            value={bannerForm.link_text}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                link_text: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Order
                          </label>
                          <input
                            type="number"
                            value={bannerForm.order}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                order: parseInt(e.target.value),
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            checked={bannerForm.is_active}
                            onChange={(e) =>
                              setBannerForm({
                                ...bannerForm,
                                is_active: e.target.checked,
                              })
                            }
                            className="mr-3 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                          />
                          <label className="text-sm font-medium text-gray-700">
                            Active
                          </label>
                        </div>

                        <div className="flex space-x-4">
                          <button
                            onClick={handleSaveBanner}
                            className="bg-blue-500 text-white px-6 py-2 rounded-lg hover:bg-blue-600 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            onClick={resetForms}
                            className="bg-gray-500 text-white px-6 py-2 rounded-lg hover:bg-gray-600 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {activeTab === "assets" && (
                      <div className="space-y-6">
                        <h4 className="text-lg font-semibold">Upload Asset</h4>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            File
                          </label>
                          <input
                            type="file"
                            onChange={(e) =>
                              setAssetFile(e.target.files?.[0] || null)
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            accept="image/*,video/*,.pdf,.doc,.docx"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Name
                          </label>
                          <input
                            type="text"
                            value={assetForm.name}
                            onChange={(e) =>
                              setAssetForm({
                                ...assetForm,
                                name: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Description
                          </label>
                          <textarea
                            value={assetForm.description}
                            onChange={(e) =>
                              setAssetForm({
                                ...assetForm,
                                description: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg h-24 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Alt Text
                          </label>
                          <input
                            type="text"
                            value={assetForm.alt_text}
                            onChange={(e) =>
                              setAssetForm({
                                ...assetForm,
                                alt_text: e.target.value,
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Tags (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={assetForm.tags.join(", ")}
                            onChange={(e) =>
                              setAssetForm({
                                ...assetForm,
                                tags: e.target.value
                                  .split(",")
                                  .map((tag) => tag.trim()),
                              })
                            }
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div className="flex space-x-4">
                          <button
                            onClick={handleUploadAsset}
                            disabled={!assetFile}
                            className="bg-blue-500 text-white px-6 py-2 rounded-lg hover:bg-blue-600 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                          >
                            Upload
                          </button>
                          <button
                            onClick={resetForms}
                            className="bg-gray-500 text-white px-6 py-2 rounded-lg hover:bg-gray-600 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContentManagerPage;
