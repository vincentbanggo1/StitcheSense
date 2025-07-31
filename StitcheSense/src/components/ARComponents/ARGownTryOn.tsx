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
        // Auto-select a wedding dress template for wedding gowns
        const weddingTemplate = response.data.templates.find((t: DressTemplate) => 
          t.type === 'wedding_dress' || t.id.includes('wedding')
        );
        if (weddingTemplate && gown.category === 'wedding') {
          setSelectedTemplate(weddingTemplate);
        } else if (response.data.templates.length > 0) {
          setSelectedTemplate(response.data.templates[0]);
        }
      }
    } catch (err) {
      setError('Failed to load dress templates');
      console.error('Error loading templates:', err);
    }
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
          gown_category: gown.category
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

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-6xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-2xl font-bold">Try On: {gown.name}</h2>
            <p className="text-gray-600">${gown.price} • {gown.fabric}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-xl font-bold w-8 h-8 flex items-center justify-center"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Controls Panel */}
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold mb-2">Controls</h3>
              <div className="space-y-2">
                {!isConnected ? (
                  <button
                    onClick={startARSession}
                    className="w-full bg-purple-500 text-white px-4 py-2 rounded hover:bg-purple-600 transition-colors"
                  >
                    Start AR Try-On
                  </button>
                ) : (
                  <button
                    onClick={stopARSession}
                    className="w-full bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 transition-colors"
                  >
                    Stop AR Session
                  </button>
                )}
                
                <div className="text-sm">
                  <span className={`inline-block w-2 h-2 rounded-full mr-2 ${
                    isConnected ? 'bg-green-500' : 'bg-red-500'
                  }`}></span>
                  {isConnected ? 'Connected' : 'Disconnected'}
                </div>
                
                {isProcessing && (
                  <div className="text-sm text-purple-600">
                    Processing frame...
                  </div>
                )}
                
                {/* Performance Display */}
                {isConnected && (
                  <div className="text-sm bg-gray-50 p-2 rounded">
                    <div>FPS: {fps}</div>
                    <div>Frames: {frameCount}</div>
                    <div className={`${processingQueueRef.current ? 'text-orange-600' : 'text-green-600'}`}>
                      {processingQueueRef.current ? 'Processing...' : 'Ready'}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Dress Templates */}
            <div>
              <h3 className="text-lg font-semibold mb-2">Dress Styles</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {dressTemplates.map((template) => (
                  <button
                    key={template.id}
                    onClick={() => changeDress(template)}
                    className={`w-full text-left p-3 rounded border ${
                      selectedTemplate?.id === template.id
                        ? 'border-purple-500 bg-purple-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{template.name}</div>
                    <div className="text-sm text-gray-600">{template.description}</div>
                    <div className="text-xs text-gray-500">Type: {template.type}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Measurements */}
            {measurements && (
              <div>
                <h3 className="text-lg font-semibold mb-2">Live Measurements</h3>
                <div className="bg-gray-50 p-3 rounded text-sm space-y-1">
                  {Object.entries(measurements).map(([key, value]) => (
                    <div key={key} className="flex justify-between">
                      <span className="capitalize">{key.replace('_', ' ')}:</span>
                      <span>{typeof value === 'number' ? value.toFixed(1) : String(value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Video Feed */}
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold mb-2">Camera Feed</h3>
              <div className="relative">
                <video
                  ref={videoRef}
                  className="w-full h-64 bg-black rounded"
                  autoPlay
                  muted
                  playsInline
                />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            </div>
          </div>

          {/* AR Result */}
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold mb-2">AR Try-On Result</h3>
              <div className="relative">
                {processedFrame ? (
                  <img
                    src={processedFrame}
                    alt="AR Processed Frame"
                    className="w-full h-64 object-cover bg-black rounded"
                  />
                ) : (
                  <div className="w-full h-64 bg-gray-200 rounded flex items-center justify-center">
                    <span className="text-gray-500">
                      {isConnected ? 'Processing...' : 'Start AR session to see results'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 text-sm text-gray-600 border-t pt-4">
          <p><strong>Instructions:</strong></p>
          <ul className="list-disc list-inside space-y-1">
            <li>Click "Start AR Try-On" to begin</li>
            <li>Allow camera access when prompted</li>
            <li>Stand in front of the camera with good lighting</li>
            <li>Try different dress styles from the options on the left</li>
            <li>The AR result will show how the gown looks on you</li>
            <li>View your live measurements to ensure proper fit</li>
          </ul>
        </div>

        {/* Action buttons */}
        <div className="mt-6 flex justify-center gap-4 border-t pt-4">
          <button className="bg-purple-500 text-white px-6 py-2 rounded-lg hover:bg-purple-600 transition-colors">
            Save Try-On Session
          </button>
          <button className="border border-purple-500 text-purple-500 px-6 py-2 rounded-lg hover:bg-purple-500 hover:text-white transition-colors">
            Add to Wishlist
          </button>
          <button 
            onClick={onClose}
            className="bg-gray-500 text-white px-6 py-2 rounded-lg hover:bg-gray-600 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ARGownTryOn;
