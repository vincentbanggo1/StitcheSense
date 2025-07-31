import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import type { Product } from '../../services/api';

interface DressTemplate {
  id: string;
  name: string;
  type: string;
  description: string;
  config: {
    bodice_color?: [number, number, number];
    skirt_color?: [number, number, number];
    opacity: number;
    fabric_type?: string;
    price?: number;
    sizes?: string[];
    gown_image_url?: string;
    gown_image_data?: string;
    gown_image_content_type?: string;
    use_actual_gown?: boolean;
  };
}

interface Measurements {
  shoulder_width?: number;
  torso_length?: number;
  hip_width?: number;
  arm_length?: number;
  confidence_score?: number;
  [key: string]: number | string | undefined;
}

interface ARGownTryOnProps {
  gown: Product;
  onClose: () => void;
}

const ARGownTryOn: React.FC<ARGownTryOnProps> = ({ gown, onClose }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [dressTemplates, setDressTemplates] = useState<DressTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<DressTemplate | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string>('');
  const [processedFrame, setProcessedFrame] = useState<string>('');
  const [measurements, setMeasurements] = useState<Measurements | null>(null);
  const [fps, setFps] = useState<number>(0);
  const [frameCount, setFrameCount] = useState<number>(0);
  const [lastFrameTime, setLastFrameTime] = useState<number>(Date.now());
  const [showOriginalCamera, setShowOriginalCamera] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number>(0);
  const processingQueueRef = useRef<boolean>(false);

  const API_BASE = 'http://localhost:8000/api';

  useEffect(() => {
    loadDressTemplates();
    return () => {
      cleanup();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadDressTemplates = async () => {
    try {
      const response = await axios.get(`${API_BASE}/ar/dress-templates`);
      if (response.data.success) {
        setDressTemplates(response.data.templates);
        
        // Create a custom template based on the actual gown properties
        const customTemplate: DressTemplate = {
          id: `custom_${gown._id}`,
          name: gown.name,
          type: gown.category === 'wedding' ? 'wedding_dress' : 
                gown.category === 'debut' ? 'evening_gown' : 'cocktail_dress',
          description: gown.description,
          config: {
            bodice_color: getColorFromGown(gown.color),
            skirt_color: getColorFromGown(gown.color),
            opacity: 0.7,
            fabric_type: gown.fabric,
            price: gown.price,
            sizes: gown.available_sizes,
            // Add the actual gown image data (base64 encoded)
            gown_image_data: gown.images?.[0]?.data,
            gown_image_content_type: gown.images?.[0]?.content_type,
            gown_image_url: gown.ar_model?.url, // AR model URL if available
            use_actual_gown: true // Flag to tell backend to use real gown image
          }
        };
        
        // Add the custom template at the beginning
        const templatesWithCustom = [customTemplate, ...response.data.templates];
        setDressTemplates(templatesWithCustom);
        
        // Auto-select the custom template for this specific gown
        setSelectedTemplate(customTemplate);
      }
    } catch (err) {
      setError('Failed to load dress templates');
      console.error('Error loading templates:', err);
    }
  };

  // Helper function to convert color name to RGB values
  const getColorFromGown = (colorName: string): [number, number, number] => {
    const colorMap: { [key: string]: [number, number, number] } = {
      'white': [255, 255, 255],
      'ivory': [255, 255, 240],
      'champagne': [247, 231, 206],
      'blush': [255, 182, 193],
      'rose gold': [183, 110, 121],
      'pink': [255, 192, 203],
      'lavender': [230, 230, 250],
      'emerald': [80, 200, 120],
      'midnight blue': [25, 25, 112],
      'charcoal': [54, 69, 79],
      'wine': [114, 47, 55],
      'silver': [192, 192, 192],
      'black': [0, 0, 0]
    };
    
    const normalizedColor = colorName.toLowerCase();
    return colorMap[normalizedColor] || [128, 128, 128]; // Default gray if color not found
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 640 }, 
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      streamRef.current = stream;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (error) {
      setError('Failed to access camera');
      console.error('Camera error:', error);
    }
  };

  const cleanup = () => {
    // Stop camera
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // Close WebSocket
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // Cancel animation frame
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    setIsConnected(false);
    setProcessedFrame('');
    setMeasurements(null);
    processingQueueRef.current = false;
  };

  const connectWebSocket = () => {
    const sessionId = `ar_session_${Date.now()}`;
    const ws = new WebSocket(`ws://localhost:8000/api/ar/ws/ar-fitting/${sessionId}`);
    
    ws.onopen = () => {
      console.log('AR WebSocket connected');
      setIsConnected(true);
      setError('');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('Received AR data:', {
          type: data.type,
          success: data.data?.success,
          has_frame: !!data.data?.frame,
          has_measurements: !!data.data?.measurements
        });
        
        if (data.type === 'frame_result') {
          processingQueueRef.current = false;
          setIsProcessing(false);
          
          // Update FPS
          const now = Date.now();
          const timeDiff = now - lastFrameTime;
          setLastFrameTime(now);
          setFps(Math.round(1000 / timeDiff));
          setFrameCount(prev => prev + 1);
          
          if (data.data.success) {
            setProcessedFrame(data.data.frame);
            if (data.data.measurements) {
              setMeasurements(data.data.measurements);
            }
          } else {
            setError(data.data.message || 'Processing failed');
            console.error('Backend processing error:', data.data.message);
          }
        } else if (data.type === 'pong') {
          // Keepalive response
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
        setError('WebSocket message parsing failed');
      }
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setIsConnected(false);
    };

    ws.onerror = (err) => {
      console.error('WebSocket error:', err);
      setError('WebSocket connection failed');
      setIsConnected(false);
    };

    wsRef.current = ws;
  };

  const startARSession = async () => {
    try {
      setError('');
      await startCamera();
      connectWebSocket();
      
      // Start real-time processing with requestAnimationFrame
      const startProcessing = () => {
        processFrame();
        animationFrameRef.current = requestAnimationFrame(startProcessing);
      };
      
      setTimeout(() => {
        startProcessing();
      }, 1000);
      
    } catch (error) {
      setError('Failed to start AR session');
      console.error('AR session error:', error);
    }
  };

  const processFrame = () => {
    if (!videoRef.current || !canvasRef.current || !wsRef.current || !selectedTemplate) {
      return;
    }

    // Skip frame if still processing previous one
    if (processingQueueRef.current || isProcessing) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;

    // Set canvas size to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // Draw current video frame to canvas
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    // Convert canvas to base64 with optimized quality for speed
    const frameData = canvas.toDataURL('image/jpeg', 0.6);
    
    if (wsRef.current.readyState === WebSocket.OPEN) {
      processingQueueRef.current = true;
      setIsProcessing(true);
      
      const message = {
        type: 'frame',
        frame_data: frameData,
        dress_config: {
          type: selectedTemplate.type,
          ...selectedTemplate.config,
          gown_name: gown.name,
          gown_category: gown.category,
          gown_id: gown._id,
          gown_fabric: gown.fabric,
          gown_color: gown.color,
          gown_price: gown.price,
          available_sizes: gown.available_sizes,
          // Include the actual gown image assets
          gown_image_data: gown.images?.[0]?.data, // Base64 image data
          gown_image_content_type: gown.images?.[0]?.content_type, // MIME type
          gown_ar_model_url: gown.ar_model?.url, // AR model URL if available
          gown_all_images: gown.images?.map(img => ({
            data: img.data,
            content_type: img.content_type,
            is_primary: img.is_primary
          })) || [],
          use_actual_gown: true,
          // Add detailed styling information
          gown_description: gown.description,
          is_custom_gown: selectedTemplate.id.startsWith('custom_'),
          has_ar_fitting: gown.has_ar_fitting
        }
      };
      
      wsRef.current.send(JSON.stringify(message));
    }
  };

  const changeDress = (template: DressTemplate) => {
    setSelectedTemplate(template);
  };

  const stopARSession = () => {
    cleanup();
  };

  // Capture photo from the current AR or camera view
  const capturePhoto = () => {
    let dataUrl = '';
    if (processedFrame && !showOriginalCamera) {
      // Capture the AR processed frame
      dataUrl = processedFrame;
    } else if (canvasRef.current) {
      // Capture the current camera frame from canvas
      dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.9);
    }
    if (dataUrl) {
      // Create a download link and trigger download
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${gown.name.replace(/\s+/g, '_')}_tryon.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-indigo-50">
      {/* Elegant Header */}
      <div className="bg-white/90 backdrop-blur-lg border-b border-purple-100 sticky top-0 z-20 shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-6">
              <button
                onClick={onClose}
                className="group flex items-center space-x-3 text-gray-600 hover:text-purple-600 transition-all duration-300 transform hover:scale-105"
              >
                <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </div>
                <span className="font-medium">Back to Collection</span>
              </button>
              
              <div className="h-8 w-px bg-gradient-to-b from-purple-200 to-pink-200"></div>
              
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 via-pink-500 to-indigo-600 bg-clip-text text-transparent">
                  Virtual Try-On Studio
                </h1>
                <p className="text-gray-600 font-medium">Experience the magic of {gown.name}</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-6">
              <div className="text-right">
                <div className="text-xl font-bold text-gray-900">{gown.name}</div>
                <div className="text-purple-600 font-semibold">${gown.price.toLocaleString()} • {gown.fabric}</div>
              </div>
              
              <div className="flex items-center space-x-2">
                <div className={`w-4 h-4 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse shadow-lg shadow-emerald-200' : 'bg-red-400'}`}></div>
                <span className="text-sm font-medium text-gray-600">
                  {isConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded-r-lg">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <p className="text-red-700 font-medium">{error}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Combined Sidebar - All Controls & Info */}
          <div className="lg:col-span-1 space-y-6">
            
            {/* Gown Showcase */}
            <div className="bg-white/70 backdrop-blur-md rounded-2xl p-6 shadow-xl border border-white/20">
              <div className="text-center mb-6">
                <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center shadow-lg">
                  <span className="text-2xl text-white font-bold">{gown.name.charAt(0)}</span>
                </div>
                <h2 className="text-xl font-bold text-gray-900 mb-2">{gown.name}</h2>
                <div className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-purple-100 text-purple-800">
                  {gown.category.charAt(0).toUpperCase() + gown.category.slice(1)} Collection
                </div>
              </div>
              
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-700">Price</span>
                  <span className="font-bold text-purple-600 text-lg">${gown.price.toLocaleString()}</span>
                </div>
                
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-700">Fabric</span>
                  <span className="font-semibold text-gray-900">{gown.fabric}</span>
                </div>
                
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-700">Color</span>
                  <div className="flex items-center space-x-2">
                    <div 
                      className="w-4 h-4 rounded-full border-2 border-gray-300"
                      style={{ backgroundColor: `rgb(${getColorFromGown(gown.color).join(',')})` }}
                    ></div>
                    <span className="font-semibold text-gray-900 capitalize">{gown.color}</span>
                  </div>
                </div>
                
                <div className="p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-700 block mb-2">Available Sizes</span>
                  <div className="flex flex-wrap gap-2">
                    {gown.available_sizes.map((size) => (
                      <span key={size} className="px-3 py-1 bg-white border border-purple-200 text-purple-700 rounded-lg text-sm font-medium">
                        {size}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            
            {/* AR Controls */}
            <div className="bg-white/70 backdrop-blur-md rounded-2xl p-6 shadow-xl border border-white/20">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                AR Controls
              </h3>
              
              <div className="space-y-4">
                {!isConnected ? (
                  <button
                    onClick={startARSession}
                    className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold py-4 px-6 rounded-xl hover:from-purple-700 hover:to-pink-700 transition-all duration-300 transform hover:scale-105 shadow-lg"
                  >
                    <div className="flex items-center justify-center space-x-2">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>Start Virtual Try-On</span>
                    </div>
                  </button>
                ) : (
                  <button
                    onClick={stopARSession}
                    className="w-full bg-gradient-to-r from-red-500 to-red-600 text-white font-semibold py-4 px-6 rounded-xl hover:from-red-600 hover:to-red-700 transition-all duration-300 shadow-lg"
                  >
                    <div className="flex items-center justify-center space-x-2">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10h6v4H9z" />
                      </svg>
                      <span>Stop AR Session</span>
                    </div>
                  </button>
                )}
                
                {/* Status & Performance */}
                {isConnected && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-medium text-emerald-800">Live Statistics</span>
                      {isProcessing && (
                        <div className="flex items-center space-x-2 text-orange-600">
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-orange-600"></div>
                          <span className="text-sm">Processing...</span>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="bg-white rounded p-2 text-center">
                        <div className="font-bold text-emerald-600">{fps}</div>
                        <div className="text-gray-600">FPS</div>
                      </div>
                      <div className="bg-white rounded p-2 text-center">
                        <div className="font-bold text-emerald-600">{frameCount}</div>
                        <div className="text-gray-600">Frames</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            {/* Live Measurements */}
            {measurements && (
              <div className="bg-white/70 backdrop-blur-md rounded-2xl p-6 shadow-xl border border-white/20">
                <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zM21 5a2 2 0 00-2-2h-4a2 2 0 00-2 2v12a4 4 0 004 4h4a2 2 0 002-2V5z" />
                  </svg>
                  Body Measurements
                </h3>
                <div className="space-y-3">
                  {Object.entries(measurements).map(([key, value]) => (
                    <div key={key} className="flex justify-between items-center p-2 bg-gray-50 rounded-lg">
                      <span className="text-gray-700 font-medium capitalize">{key.replace('_', ' ')}</span>
                      <span className="font-bold text-purple-600">
                        {typeof value === 'number' ? `${value.toFixed(1)}cm` : String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Style Variations */}
            <div className="bg-white/70 backdrop-blur-md rounded-2xl p-6 shadow-xl border border-white/20">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zM21 5a2 2 0 00-2-2h-4a2 2 0 00-2 2v12a4 4 0 004 4h4a2 2 0 002-2V5z" />
                </svg>
                Style Options
              </h3>
              
              <div className="space-y-3 max-h-60 overflow-y-auto custom-scrollbar">
                {dressTemplates.map((template) => (
                  <button
                    key={template.id}
                    onClick={() => changeDress(template)}
                    className={`w-full text-left p-3 rounded-xl border-2 transition-all duration-300 transform hover:scale-105 ${
                      selectedTemplate?.id === template.id
                        ? 'border-purple-500 bg-purple-50 shadow-lg'
                        : 'border-gray-200 hover:border-purple-300 bg-white hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="font-semibold text-gray-900 text-sm">{template.name}</div>
                      {template.id.startsWith('custom_') && (
                        <span className="text-xs bg-gradient-to-r from-purple-600 to-pink-600 text-white px-2 py-1 rounded-full font-medium">
                          ✨ Your Gown
                        </span>
                      )}
                    </div>
                    
                    <div className="text-xs text-gray-600 mb-2">{template.description}</div>
                    
                    <div className="flex items-center justify-between text-xs">
                      <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded-lg font-medium">
                        {template.type.replace('_', ' ')}
                      </span>
                      {template.config.fabric_type && (
                        <span className="text-purple-600 font-medium">
                          {template.config.fabric_type} • ${template.config.price}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            
            {/* Usage Tips */}
            <div className="bg-gradient-to-br from-purple-50 to-pink-50 border border-purple-100 rounded-2xl p-6">
              <h3 className="text-lg font-bold text-purple-900 mb-4 flex items-center">
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Quick Tips
              </h3>
              
              <div className="space-y-3 text-sm text-purple-800">
                <div className="flex items-start space-x-3">
                  <div className="w-6 h-6 bg-purple-200 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-purple-700 font-bold text-xs">1</span>
                  </div>
                  <div>
                    <div className="font-medium">Good Lighting</div>
                    <div className="text-purple-600">Bright, even lighting works best</div>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <div className="w-6 h-6 bg-purple-200 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-purple-700 font-bold text-xs">2</span>
                  </div>
                  <div>
                    <div className="font-medium">Stand Back</div>
                    <div className="text-purple-600">3-4 feet from camera</div>
                  </div>
                </div>
                
                <div className="flex items-start space-x-3">
                  <div className="w-6 h-6 bg-purple-200 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-purple-700 font-bold text-xs">3</span>
                  </div>
                  <div>
                    <div className="font-medium">Clear Background</div>
                    <div className="text-purple-600">Plain wall behind you</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* Large AR Camera Display */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Main AR Display */}
            <div className="bg-white/70 backdrop-blur-md rounded-2xl p-6 shadow-xl border border-white/20">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-gray-900">Live Try-On Experience</h3>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2 text-sm text-gray-600">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <span>Live Camera</span>
                  </div>
                  <div className="flex items-center space-x-2 text-sm text-gray-600">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                    <span>AI Processing</span>
                  </div>
                </div>
              </div>
              
              {/* Combined Camera/AR View */}
              <div className="relative">
                <div className="aspect-[3/4] lg:aspect-[9/12] xl:aspect-[4/5] bg-gradient-to-br from-gray-900 to-gray-800 rounded-xl overflow-hidden shadow-lg relative min-h-[500px] lg:min-h-[600px] xl:min-h-[700px]">
                  {/* Camera Feed - Always visible */}
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover absolute inset-0"
                    autoPlay
                    muted
                    playsInline
                  />
                  <canvas ref={canvasRef} className="hidden" />
                  
                  {/* AR Overlay - Shows when processed frame is available and not showing original */}
                  {processedFrame && !showOriginalCamera && (
                    <img
                      src={processedFrame}
                      alt="AR Processed Frame"
                      className="w-full h-full object-cover absolute inset-0 z-10"
                    />
                  )}
                  
                  {/* Top Overlay - Status */}
                  <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-20">
                    <div className="bg-black/50 backdrop-blur-sm rounded-lg px-3 py-1 text-white text-sm font-medium">
                      {processedFrame && !showOriginalCamera ? '✨ AR Enhanced' : 'Live Camera'}
                    </div>
                    
                    {isProcessing && (
                      <div className="bg-black/50 backdrop-blur-sm rounded-lg px-3 py-1 text-white text-sm font-medium flex items-center space-x-2">
                        <div className="animate-spin w-4 h-4 border-2 border-white/30 border-t-white rounded-full"></div>
                        <span>Processing...</span>
                      </div>
                    )}
                  </div>
                  
                  {/* Bottom Overlay - Gown Info */}
                  {processedFrame && !showOriginalCamera && (
                    <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end z-20">
                      <div className="bg-black/50 backdrop-blur-sm rounded-lg px-3 py-1 text-white text-sm font-medium">
                        <div className="flex items-center space-x-2">
                          <span>✨ {gown.name}</span>
                          <span className="text-xs bg-white/20 px-2 py-1 rounded-full">{gown.color}</span>
                        </div>
                      </div>
                      
                      <div className="bg-black/50 backdrop-blur-sm rounded-lg px-3 py-1 text-white text-sm font-medium">
                        ${gown.price.toLocaleString()}
                      </div>
                    </div>
                  )}
                  
                  {/* Center Loading State - When not connected or no processed frame */}
                  {!isConnected && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 z-15">
                      <div className="text-center text-white">
                        <svg className="w-16 h-16 mx-auto text-white/60 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-lg font-medium mb-2">Ready for Virtual Try-On</p>
                        <p className="text-sm text-white/80">Start AR session to see yourself in {gown.name}</p>
                      </div>
                    </div>
                  )}
                  
                  {isConnected && !processedFrame && (
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-purple-900/20 to-pink-900/20 z-15">
                      <div className="text-center text-white">
                        <div className="animate-spin w-12 h-12 border-4 border-white/30 border-t-white rounded-full mx-auto mb-4"></div>
                        <p className="text-lg font-medium mb-2">Preparing your try-on...</p>
                        <p className="text-sm text-white/80">Stand in front of the camera with good lighting</p>
                      </div>
                    </div>
                  )}
                </div>
                
                {/* Camera/AR Toggle Button */}
                {processedFrame && (
                  <div className="absolute top-6 right-6 flex space-x-2 z-30">
                    <button 
                      onClick={() => setShowOriginalCamera(!showOriginalCamera)}
                      className={`p-3 rounded-lg shadow-lg transition-all duration-300 ${
                        showOriginalCamera 
                          ? 'bg-purple-600 text-white' 
                          : 'bg-white/90 hover:bg-white text-gray-800'
                      }`}
                      title={showOriginalCamera ? "Show AR Result" : "Show Original Camera"}
                    >
                      {showOriginalCamera ? (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                )}

                {/* Floating Quick Actions */}
                <div className="absolute bottom-6 right-6 flex flex-col space-y-3 z-30">
                  <button 
                    onClick={capturePhoto}
                    className="group bg-gradient-to-r from-purple-600 to-purple-700 text-white p-4 rounded-full shadow-xl hover:from-purple-700 hover:to-purple-800 transition-all duration-300 transform hover:scale-110"
                    title="Capture Photo"
                  >
                    <svg className="w-6 h-6 group-hover:animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </button>
                  
                  <button className="group bg-gradient-to-r from-pink-600 to-pink-700 text-white p-4 rounded-full shadow-xl hover:from-pink-700 hover:to-pink-800 transition-all duration-300 transform hover:scale-110"
                    title="Add to Wishlist"
                  >
                    <svg className="w-6 h-6 group-hover:animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                  </button>
                  
                  <button className="group bg-gradient-to-r from-green-600 to-green-700 text-white p-4 rounded-full shadow-xl hover:from-green-700 hover:to-green-800 transition-all duration-300 transform hover:scale-110"
                    title="Order Now"
                  >
                    <svg className="w-6 h-6 group-hover:animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                    </svg>
                  </button>
                  
                  <button className="group bg-gradient-to-r from-blue-600 to-blue-700 text-white p-4 rounded-full shadow-xl hover:from-blue-700 hover:to-blue-800 transition-all duration-300 transform hover:scale-110"
                    title="Share"
                  >
                    <svg className="w-6 h-6 group-hover:animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* Custom Scrollbar Styles */}
      <style dangerouslySetInnerHTML={{
        __html: `
          .custom-scrollbar::-webkit-scrollbar {
            width: 6px;
          }
          .custom-scrollbar::-webkit-scrollbar-track {
            background: #f1f1f1;
            border-radius: 10px;
          }
          .custom-scrollbar::-webkit-scrollbar-thumb {
            background: linear-gradient(to bottom, #9333ea, #ec4899);
            border-radius: 10px;
          }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover {
            background: linear-gradient(to bottom, #7c3aed, #db2777);
          }
        `
      }} />
    </div>
  );
};

export default ARGownTryOn;
