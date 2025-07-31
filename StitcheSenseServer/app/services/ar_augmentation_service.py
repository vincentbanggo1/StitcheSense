"""
AR Dress Augmentation Service with MediaPipe
Real-time dress fitting and augmentation using computer vision
"""

import cv2
import numpy as np
try:
    import tensorflow as tf
    import tensorflow_hub as hub
    TENSORFLOW_AVAILABLE = True
except ImportError:
    TENSORFLOW_AVAILABLE = False
    
import mediapipe as mp
from typing import Dict, Any, Tuple, Optional, List
import base64
from io import BytesIO
from PIL import Image, ImageDraw
import json
import asyncio
import logging

logger = logging.getLogger(__name__)


class ARDressAugmentationService:
    """AR Dress Augmentation Service using MediaPipe and OpenCV"""
    
    def __init__(self):
        self.pose_detector = mp.solutions.pose.Pose(
            static_image_mode=False,
            model_complexity=2,
            enable_segmentation=True,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5
        )
        
        # TensorFlow models (optional)
        self.tensorflow_available = TENSORFLOW_AVAILABLE
        if TENSORFLOW_AVAILABLE:
            logger.info("TensorFlow available - enhanced AR features enabled")
            self._load_tensorflow_models()
        else:
            logger.info("TensorFlow not available - using MediaPipe only")
        
        # Pose landmarks for dress fitting
        self.dress_landmarks = {
            'shoulders': [11, 12],  # Left shoulder, Right shoulder
            'chest': [11, 12, 23, 24],  # Shoulders + Hips for chest area
            'waist': [23, 24],  # Left hip, Right hip
            'hips': [23, 24, 25, 26],  # Hips + Knees
            'arms': [11, 13, 15, 12, 14, 16],  # Shoulder-Elbow-Wrist chain
            'torso': [11, 12, 23, 24]  # Full torso area
        }
        
        # Color mapping for different dress parts
        self.color_map = {
            'bodice': (255, 182, 193),  # Light pink
            'skirt': (176, 196, 222),   # Light steel blue
            'sleeves': (221, 160, 221), # Plum
            'overlay': (255, 255, 255, 128)  # Semi-transparent white
        }
    
    def _load_tensorflow_models(self):
        """Load pre-trained TensorFlow models for advanced processing (optional)"""
        if not TENSORFLOW_AVAILABLE:
            return
            
        try:
            # Note: Simplified for now - can be extended later
            logger.info("TensorFlow models setup ready (models will be loaded on demand)")
        except Exception as e:
            logger.warning(f"Failed to setup TensorFlow models: {e}")
            self.tensorflow_available = False
    
    async def process_frame_for_ar(self, frame_data: bytes, dress_config: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process a single frame for AR dress augmentation with optimized performance
        
        Args:
            frame_data: Raw image data
            dress_config: Configuration for dress type, color, style, etc.
        
        Returns:
            Dictionary containing augmented frame and metadata
        """
        try:
            logger.info(f"Starting frame processing: frame_data_size={len(frame_data)}, dress_config={dress_config}")
            
            # Decode image
            nparr = np.frombuffer(frame_data, np.uint8)
            frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if frame is None:
                logger.error("Failed to decode frame data")
                raise ValueError("Invalid frame data")
            
            logger.info(f"Frame decoded successfully: shape={frame.shape}")
            
            # Resize frame for faster processing (optional, can be configured)
            original_height, original_width = frame.shape[:2]
            max_width = 640  # Optimize for speed vs quality
            if original_width > max_width:
                scale = max_width / original_width
                new_width = max_width
                new_height = int(original_height * scale)
                frame_resized = cv2.resize(frame, (new_width, new_height))
                scale_factor = scale
                logger.info(f"Frame resized from {original_width}x{original_height} to {new_width}x{new_height}")
            else:
                frame_resized = frame
                scale_factor = 1.0
                logger.info("Frame size within limits, no resizing needed")
            
            # Get pose landmarks
            logger.info("Starting pose detection")
            pose_results = await self._detect_pose(frame_resized)
            
            if not pose_results.pose_landmarks:
                logger.warning("No pose detected in frame")
                return {
                    'success': False,
                    'message': 'No pose detected',
                    'frame': self._encode_frame(frame),
                    'processing_time': 0
                }
            
            logger.info("Pose detected successfully, applying dress augmentation")
            
            # Apply dress augmentation
            augmented_frame = await self._apply_dress_augmentation(
                frame_resized, pose_results, dress_config
            )
            
            # Scale back to original size if needed
            if scale_factor != 1.0:
                augmented_frame = cv2.resize(augmented_frame, (original_width, original_height))
                logger.info("Frame scaled back to original size")
            
            # Get body measurements for fitting (use original frame for accuracy)
            measurements = await self._calculate_measurements(pose_results, frame_resized.shape, scale_factor)
            logger.info(f"Measurements calculated: {measurements}")
            
            logger.info("Frame processing completed successfully")
            return {
                'success': True,
                'frame': self._encode_frame(augmented_frame),
                'measurements': measurements,
                'pose_confidence': pose_results.pose_landmarks.landmark[0].visibility,
                'dress_config': dress_config,
                'processing_time': 0  # Could add actual timing if needed
            }
            
        except Exception as e:
            logger.error(f"Error in AR processing: {e}")
            import traceback
            logger.error(f"Traceback: {traceback.format_exc()}")
            return {
                'success': False,
                'message': f'Processing error: {str(e)}',
                'frame': self._encode_frame(frame) if 'frame' in locals() else None,
                'processing_time': 0
            }
    
    async def _detect_pose(self, frame: np.ndarray):
        """Detect pose using MediaPipe"""
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        return self.pose_detector.process(rgb_frame)
    
    async def _apply_dress_augmentation(self, frame: np.ndarray, pose_results, dress_config: Dict[str, Any]) -> np.ndarray:
        """Apply dress augmentation to the frame using actual gown data"""
        augmented_frame = frame.copy()
        landmarks = pose_results.pose_landmarks.landmark
        
        h, w, _ = frame.shape
        
        # Convert normalized coordinates to pixel coordinates
        pose_points = {}
        for i, landmark in enumerate(landmarks):
            pose_points[i] = (int(landmark.x * w), int(landmark.y * h))
        
        # Check if we have actual gown image data from database
        use_actual_gown = dress_config.get('use_actual_gown', False)
        gown_image_data = dress_config.get('gown_image_data')
        
        if use_actual_gown and gown_image_data:
            logger.info("Using actual gown image from database for AR rendering")
            # Load and process the actual gown image
            actual_gown_image = await self._load_gown_image(gown_image_data, dress_config.get('gown_image_content_type'))
            if actual_gown_image is not None:
                # Apply the actual gown image to the body pose
                augmented_frame = await self._apply_actual_gown_image(augmented_frame, pose_points, actual_gown_image, dress_config)
                return augmented_frame
            else:
                logger.warning("Failed to load actual gown image, falling back to template rendering")
        
        # Fallback to template-based rendering if no actual gown image
        logger.info("Using template-based dress rendering")
        
        # Get actual gown information if available
        gown_color = dress_config.get('gown_color', 'white')
        gown_fabric = dress_config.get('gown_fabric', 'satin')
        gown_category = dress_config.get('gown_category', 'wedding')
        
        # Convert gown color to RGB
        color_rgb = self._get_color_from_name(gown_color)
        
        # Apply different dress types based on actual gown category
        dress_type = dress_config.get('type', 'evening_gown')
        
        # Use actual gown data for more realistic rendering
        enhanced_config = {
            **dress_config,
            'bodice_color': color_rgb,
            'skirt_color': color_rgb,
            'fabric_texture': gown_fabric,
            'category': gown_category
        }
        
        if dress_type == 'evening_gown' or gown_category == 'debut':
            augmented_frame = await self._apply_evening_gown(augmented_frame, pose_points, enhanced_config)
        elif dress_type == 'wedding_dress' or gown_category == 'wedding':
            augmented_frame = await self._apply_wedding_dress(augmented_frame, pose_points, enhanced_config)
        elif dress_type == 'cocktail_dress' or gown_category == 'modern':
            augmented_frame = await self._apply_cocktail_dress(augmented_frame, pose_points, enhanced_config)
        elif dress_type == 'formal_gown':
            augmented_frame = await self._apply_formal_gown(augmented_frame, pose_points, enhanced_config)
        else:
            # Default to evening gown for any unknown type
            augmented_frame = await self._apply_evening_gown(augmented_frame, pose_points, enhanced_config)
        
        return augmented_frame
    
    async def _load_gown_image(self, gown_image_data: str, content_type: str = None) -> Optional[np.ndarray]:
        """Load actual gown image from base64 data"""
        try:
            if not gown_image_data:
                logger.warning("No gown image data provided")
                return None
                
            # Remove data URL prefix if present
            if gown_image_data.startswith('data:'):
                gown_image_data = gown_image_data.split(',')[1]
            
            # Decode base64 image data
            image_bytes = base64.b64decode(gown_image_data)
            
            # Convert to PIL Image
            pil_image = Image.open(BytesIO(image_bytes))
            
            # Convert to RGB if necessary
            if pil_image.mode != 'RGB':
                pil_image = pil_image.convert('RGB')
            
            # Convert PIL image to OpenCV format
            cv_image = cv2.cvtColor(np.array(pil_image), cv2.COLOR_RGB2BGR)
            
            logger.info(f"Successfully loaded gown image: {cv_image.shape}")
            return cv_image
            
        except Exception as e:
            logger.error(f"Failed to load gown image: {e}")
            return None
    
    async def _apply_actual_gown_image(self, frame: np.ndarray, pose_points: Dict[int, Tuple[int, int]], 
                                     gown_image: np.ndarray, dress_config: Dict[str, Any]) -> np.ndarray:
        """Apply the actual gown image to the detected body pose"""
        try:
            # Get key body points for gown fitting
            left_shoulder = pose_points.get(11)
            right_shoulder = pose_points.get(12)
            left_hip = pose_points.get(23)
            right_hip = pose_points.get(24)
            left_knee = pose_points.get(25)
            right_knee = pose_points.get(26)
            left_ankle = pose_points.get(27)
            right_ankle = pose_points.get(28)
            
            if not all([left_shoulder, right_shoulder, left_hip, right_hip]):
                logger.warning("Insufficient pose landmarks for gown fitting")
                return frame
            
            # Calculate body dimensions
            shoulder_width = abs(right_shoulder[0] - left_shoulder[0])
            torso_height = abs(left_hip[1] - left_shoulder[1])
            
            # Determine gown area (from shoulders to feet or available points)
            if left_ankle and right_ankle:
                gown_height = abs(max(left_ankle[1], right_ankle[1]) - min(left_shoulder[1], right_shoulder[1]))
            elif left_knee and right_knee:
                gown_height = abs(max(left_knee[1], right_knee[1]) - min(left_shoulder[1], right_shoulder[1])) + 100
            else:
                gown_height = torso_height * 2  # Estimate
            
            # Calculate gown positioning
            gown_center_x = (left_shoulder[0] + right_shoulder[0]) // 2
            gown_top_y = min(left_shoulder[1], right_shoulder[1])
            
            # Determine gown width based on category and style
            gown_category = dress_config.get('gown_category', 'wedding')
            if gown_category == 'wedding':
                gown_width = int(shoulder_width * 2.5)  # Wide for wedding dress
            elif gown_category == 'debut':
                gown_width = int(shoulder_width * 2.2)  # Medium width for debut
            else:  # modern
                gown_width = int(shoulder_width * 1.8)  # More fitted for modern
            
            # Resize the gown image to fit the body
            gown_resized = cv2.resize(gown_image, (gown_width, gown_height))
            
            # Calculate placement coordinates
            x_start = max(0, gown_center_x - gown_width // 2)
            y_start = max(0, gown_top_y)
            x_end = min(frame.shape[1], x_start + gown_width)
            y_end = min(frame.shape[0], y_start + gown_height)
            
            # Adjust gown size if it goes beyond frame boundaries
            actual_width = x_end - x_start
            actual_height = y_end - y_start
            
            if actual_width != gown_width or actual_height != gown_height:
                gown_resized = cv2.resize(gown_resized, (actual_width, actual_height))
            
            # Create a mask to blend the gown naturally
            mask = self._create_gown_mask(gown_resized, pose_points, dress_config)
            
            # Apply the gown with blending
            frame_section = frame[y_start:y_end, x_start:x_end]
            
            # Blend the gown with the background using the mask
            alpha = dress_config.get('opacity', 0.8)
            
            # Create 3-channel mask if needed
            if len(mask.shape) == 2:
                mask_3d = cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)
            else:
                mask_3d = mask
            
            # Normalize mask to 0-1 range
            mask_normalized = mask_3d.astype(np.float32) / 255.0
            
            # Blend the images
            blended = frame_section.astype(np.float32) * (1 - mask_normalized * alpha) + \
                     gown_resized.astype(np.float32) * (mask_normalized * alpha)
            
            # Place the blended result back in the frame
            frame[y_start:y_end, x_start:x_end] = blended.astype(np.uint8)
            
            logger.info(f"Successfully applied actual gown image at position ({x_start}, {y_start}) size ({actual_width}, {actual_height})")
            
            return frame
            
        except Exception as e:
            logger.error(f"Failed to apply actual gown image: {e}")
            return frame
    
    def _create_gown_mask(self, gown_image: np.ndarray, pose_points: Dict[int, Tuple[int, int]], 
                         dress_config: Dict[str, Any]) -> np.ndarray:
        """Create a mask for natural gown blending based on body pose"""
        height, width = gown_image.shape[:2]
        mask = np.zeros((height, width), dtype=np.uint8)
        
        # Create a basic dress-shaped mask
        # Top part (bodice) - more fitted
        bodice_height = height // 3
        bodice_width = width // 2
        
        # Bottom part (skirt) - flowing
        skirt_height = height - bodice_height
        
        # Draw bodice area (fitted)
        bodice_start_x = (width - bodice_width) // 2
        cv2.rectangle(mask, 
                     (bodice_start_x, 0), 
                     (bodice_start_x + bodice_width, bodice_height), 
                     255, -1)
        
        # Draw skirt area (flowing)
        skirt_points = np.array([
            [bodice_start_x, bodice_height],
            [bodice_start_x + bodice_width, bodice_height],
            [width - 10, height - 10],
            [10, height - 10]
        ], np.int32)
        
        cv2.fillPoly(mask, [skirt_points], 255)
        
        # Apply gaussian blur for smoother blending
        mask = cv2.GaussianBlur(mask, (21, 21), 0)
        
        return mask
    
    def _get_color_from_name(self, color_name: str) -> Tuple[int, int, int]:
        """Convert color name to RGB values for better AR rendering"""
        color_map = {
            'white': (255, 255, 255),
            'ivory': (255, 255, 240),
            'champagne': (247, 231, 206),
            'blush': (255, 182, 193),
            'blush pink': (255, 182, 193),
            'rose gold': (183, 110, 121),
            'pink': (255, 192, 203),
            'lavender': (230, 230, 250),
            'emerald': (80, 200, 120),
            'midnight blue': (25, 25, 112),
            'charcoal': (54, 69, 79),
            'wine': (114, 47, 55),
            'silver': (192, 192, 192),
            'black': (0, 0, 0),
            'gold': (255, 215, 0),
            'navy': (0, 0, 128),
            'burgundy': (128, 0, 32),
            'cream': (255, 253, 208)
        }
        
        normalized_color = color_name.lower().strip()
        return color_map.get(normalized_color, (128, 128, 128))  # Default gray if color not found
    
    async def _apply_evening_gown(self, frame: np.ndarray, pose_points: Dict, config: Dict) -> np.ndarray:
        """Apply evening gown augmentation with actual gown properties"""
        overlay = frame.copy()
        
        # Get key points
        left_shoulder = pose_points.get(11)
        right_shoulder = pose_points.get(12)
        left_hip = pose_points.get(23)
        right_hip = pose_points.get(24)
        left_knee = pose_points.get(25)
        right_knee = pose_points.get(26)
        
        if all([left_shoulder, right_shoulder, left_hip, right_hip]):
            # Get actual gown color
            gown_color = config.get('bodice_color', self.color_map['bodice'])
            fabric_type = config.get('fabric_texture', 'satin')
            
            # Draw bodice (fitted top) with actual gown color
            bodice_points = np.array([
                left_shoulder,
                right_shoulder,
                (right_hip[0] + 20, right_hip[1]),
                (left_hip[0] - 20, left_hip[1])
            ], np.int32)
            
            cv2.fillPoly(overlay, [bodice_points], gown_color)
            
            # Add fabric texture effect for certain materials
            if fabric_type.lower() in ['sequin', 'beaded', 'metallic']:
                # Add sparkle effect for special fabrics
                self._add_sparkle_effect(overlay, bodice_points, gown_color)
            
            # Draw flowing skirt with same color
            if left_knee and right_knee:
                # Adjust skirt style based on fabric type
                skirt_width_multiplier = 2.5
                if fabric_type.lower() in ['tulle', 'chiffon']:
                    skirt_width_multiplier = 3.0  # More voluminous for light fabrics
                elif fabric_type.lower() in ['satin', 'silk']:
                    skirt_width_multiplier = 2.0  # More fitted for structured fabrics
                
                skirt_width = int(abs(right_shoulder[0] - left_shoulder[0]) * skirt_width_multiplier)
                skirt_points = np.array([
                    (left_hip[0] - 20, left_hip[1]),
                    (right_hip[0] + 20, right_hip[1]),
                    (right_knee[0] + skirt_width//2, right_knee[1] + 100),
                    (left_knee[0] - skirt_width//2, left_knee[1] + 100)
                ], np.int32)
                
                # Slightly lighter shade for skirt
                skirt_color = tuple(min(255, c + 20) for c in gown_color)
                cv2.fillPoly(overlay, [skirt_points], skirt_color)
        
        # Blend with original frame
        alpha = config.get('opacity', 0.7)
        return cv2.addWeighted(frame, 1 - alpha, overlay, alpha, 0)
    
    def _add_sparkle_effect(self, overlay: np.ndarray, region_points: np.ndarray, base_color: Tuple[int, int, int]):
        """Add sparkle effect for special fabric types"""
        import random
        
        # Get bounding box of the region
        x_coords = region_points[:, 0]
        y_coords = region_points[:, 1]
        min_x, max_x = np.min(x_coords), np.max(x_coords)
        min_y, max_y = np.min(y_coords), np.max(y_coords)
        
        # Add random sparkle points
        for _ in range(20):  # Number of sparkles
            x = random.randint(min_x, max_x)
            y = random.randint(min_y, max_y)
            
            # Check if point is inside the region
            if cv2.pointPolygonTest(region_points, (x, y), False) >= 0:
                # Add bright sparkle
                sparkle_color = tuple(min(255, c + 100) for c in base_color)
                cv2.circle(overlay, (x, y), 2, sparkle_color, -1)
    
    async def _apply_wedding_dress(self, frame: np.ndarray, pose_points: Dict, config: Dict) -> np.ndarray:
        """Apply wedding dress augmentation with actual gown properties and realistic styling"""
        overlay = frame.copy()
        
        # Get key points
        left_shoulder = pose_points.get(11)
        right_shoulder = pose_points.get(12)
        left_hip = pose_points.get(23)
        right_hip = pose_points.get(24)
        nose = pose_points.get(0)
        
        if all([left_shoulder, right_shoulder, left_hip, right_hip]):
            # Get actual gown properties
            gown_color = config.get('bodice_color', (255, 255, 255))  # Default white
            fabric_type = config.get('fabric_texture', 'satin')
            gown_price = config.get('gown_price', 0)
            
            # Adjust styling based on price point (higher price = more elaborate)
            is_premium = gown_price > 3000 if gown_price else False
            
            # Draw fitted bodice with sweetheart neckline
            neckline_offset = 30 if not is_premium else 20  # Higher neckline for premium
            bodice_points = np.array([
                (left_shoulder[0], left_shoulder[1] + neckline_offset),
                (right_shoulder[0], right_shoulder[1] + neckline_offset),
                (right_hip[0] + 15, right_hip[1] - 20),
                (left_hip[0] - 15, left_hip[1] - 20)
            ], np.int32)
            
            cv2.fillPoly(overlay, [bodice_points], gown_color)
            
            # Add premium details for expensive gowns
            if is_premium:
                # Add lace or beading effect
                if fabric_type.lower() in ['lace', 'beaded', 'embellished']:
                    self._add_wedding_embellishments(overlay, bodice_points, gown_color)
            
            # Draw ball gown skirt - size based on fabric type
            skirt_width_multiplier = 3.0
            if fabric_type.lower() in ['tulle', 'organza']:
                skirt_width_multiplier = 4.0  # Extra voluminous for light fabrics
            elif fabric_type.lower() in ['mikado', 'duchess satin']:
                skirt_width_multiplier = 2.5  # More structured for heavy fabrics
            
            skirt_width = int(abs(right_shoulder[0] - left_shoulder[0]) * skirt_width_multiplier)
            center_x = (left_hip[0] + right_hip[0]) // 2
            
            # Create a more realistic ball gown shape
            skirt_points = np.array([
                (left_hip[0] - 15, left_hip[1] - 20),
                (right_hip[0] + 15, right_hip[1] - 20),
                (center_x + skirt_width//2, left_hip[1] + 200),
                (center_x - skirt_width//2, left_hip[1] + 200)
            ], np.int32)
            
            # Slightly different shade for skirt to show dimension
            skirt_color = tuple(max(0, c - 10) for c in gown_color)
            cv2.fillPoly(overlay, [skirt_points], skirt_color)
            
            # Add train for premium dresses
            if is_premium:
                train_points = np.array([
                    (center_x - skirt_width//3, left_hip[1] + 180),
                    (center_x + skirt_width//3, left_hip[1] + 180),
                    (center_x + skirt_width//4, left_hip[1] + 280),
                    (center_x - skirt_width//4, left_hip[1] + 280)
                ], np.int32)
                cv2.fillPoly(overlay, [train_points], skirt_color)
            
            # Add veil if configured and it's a wedding dress
            if config.get('include_veil', True) and nose:
                veil_points = np.array([
                    (nose[0] - 80, nose[1] - 30),
                    (nose[0] + 80, nose[1] - 30),
                    (right_shoulder[0] + 40, right_shoulder[1] + 60),
                    (left_shoulder[0] - 40, left_shoulder[1] + 60)
                ], np.int32)
                
                # Semi-transparent veil
                veil_overlay = overlay.copy()
                cv2.fillPoly(veil_overlay, [veil_points], gown_color)
                overlay = cv2.addWeighted(overlay, 0.8, veil_overlay, 0.2, 0)
        
        alpha = config.get('opacity', 0.8)
        return cv2.addWeighted(frame, 1 - alpha, overlay, alpha, 0)
    
    def _add_wedding_embellishments(self, overlay: np.ndarray, region_points: np.ndarray, base_color: Tuple[int, int, int]):
        """Add embellishments like lace patterns or beading to wedding dress bodice"""
        import random
        
        # Get bounding box
        x_coords = region_points[:, 0]
        y_coords = region_points[:, 1]
        min_x, max_x = np.min(x_coords), np.max(x_coords)
        min_y, max_y = np.min(y_coords), np.max(y_coords)
        
        # Add decorative elements
        embellishment_color = tuple(min(255, c + 30) for c in base_color)
        
        # Create lace-like pattern
        for i in range(5):  # Number of decorative lines
            y = min_y + (max_y - min_y) * i // 5
            for x in range(min_x, max_x, 8):  # Spacing between elements
                if cv2.pointPolygonTest(region_points, (x, y), False) >= 0:
                    cv2.circle(overlay, (x, y), 1, embellishment_color, -1)
    
    async def _apply_cocktail_dress(self, frame: np.ndarray, pose_points: Dict, config: Dict) -> np.ndarray:
        """Apply cocktail dress augmentation with actual gown properties"""
        overlay = frame.copy()
        
        left_shoulder = pose_points.get(11)
        right_shoulder = pose_points.get(12)
        left_hip = pose_points.get(23)
        right_hip = pose_points.get(24)
        
        if all([left_shoulder, right_shoulder, left_hip, right_hip]):
            # Get actual gown properties
            gown_color = config.get('bodice_color', (0, 0, 0))  # Default black for cocktail
            fabric_type = config.get('fabric_texture', 'chiffon')
            gown_price = config.get('gown_price', 0)
            
            # Adjust length based on style
            is_mini = fabric_type.lower() in ['satin', 'taffeta']
            length_offset = 60 if is_mini else 80
            
            # Fitted dress ending above knee
            dress_points = np.array([
                left_shoulder,
                right_shoulder,
                (right_hip[0] + 25, right_hip[1] + length_offset),
                (left_hip[0] - 25, left_hip[1] + length_offset)
            ], np.int32)
            
            cv2.fillPoly(overlay, [dress_points], gown_color)
            
            # Add texture effects for premium fabrics
            if gown_price > 1500:  # Premium cocktail dress
                if fabric_type.lower() in ['sequin', 'beaded']:
                    self._add_cocktail_sparkle(overlay, dress_points, gown_color)
        
        alpha = config.get('opacity', 0.75)
        return cv2.addWeighted(frame, 1 - alpha, overlay, alpha, 0)
    
    def _add_cocktail_sparkle(self, overlay: np.ndarray, region_points: np.ndarray, base_color: Tuple[int, int, int]):
        """Add sparkle effects for premium cocktail dresses"""
        import random
        
        # Get bounding box
        x_coords = region_points[:, 0]
        y_coords = region_points[:, 1]
        min_x, max_x = np.min(x_coords), np.max(x_coords)
        min_y, max_y = np.min(y_coords), np.max(y_coords)
        
        # Add sparkle points
        sparkle_color = tuple(min(255, c + 50) for c in base_color)
        
        for _ in range(15):  # Number of sparkle points
            x = random.randint(min_x, max_x)
            y = random.randint(min_y, max_y)
            if cv2.pointPolygonTest(region_points, (x, y), False) >= 0:
                cv2.circle(overlay, (x, y), 2, sparkle_color, -1)
    
    async def _apply_formal_gown(self, frame: np.ndarray, pose_points: Dict, config: Dict) -> np.ndarray:
        """Apply formal gown with elegant draping using actual gown properties"""
        overlay = frame.copy()
        
        left_shoulder = pose_points.get(11)
        right_shoulder = pose_points.get(12)
        left_hip = pose_points.get(23)
        right_hip = pose_points.get(24)
        left_ankle = pose_points.get(27)
        right_ankle = pose_points.get(28)
        
        if all([left_shoulder, right_shoulder, left_hip, right_hip]):
            # Get actual gown properties
            gown_color = config.get('bodice_color', (128, 0, 128))  # Default purple
            fabric_type = config.get('fabric_texture', 'chiffon')
            gown_price = config.get('gown_price', 0)
            
            # Empire waist design - adjust based on price point
            waist_position = 60 if gown_price > 2000 else 70  # Higher waist for premium
            bodice_points = np.array([
                left_shoulder,
                right_shoulder,
                (right_shoulder[0], right_shoulder[1] + waist_position),
                (left_shoulder[0], left_shoulder[1] + waist_position)
            ], np.int32)
            
            cv2.fillPoly(overlay, [bodice_points], gown_color)
            
            # Flowing skirt to ankles - adjust flow based on fabric
            if left_ankle and right_ankle:
                skirt_flow = 30
                if fabric_type.lower() in ['chiffon', 'organza']:
                    skirt_flow = 50  # More flowing for light fabrics
                elif fabric_type.lower() in ['crepe', 'jersey']:
                    skirt_flow = 20  # More fitted for structured fabrics
                
                skirt_points = np.array([
                    (left_shoulder[0], left_shoulder[1] + waist_position),
                    (right_shoulder[0], right_shoulder[1] + waist_position),
                    (right_ankle[0] + skirt_flow, right_ankle[1]),
                    (left_ankle[0] - skirt_flow, left_ankle[1])
                ], np.int32)
                
                # Slightly different shade for depth
                skirt_color = tuple(max(0, c - 15) for c in gown_color)
                cv2.fillPoly(overlay, [skirt_points], skirt_color)
                
                # Add premium details
                if gown_price > 2500:
                    if fabric_type.lower() in ['sequin', 'beaded', 'embellished']:
                        self._add_formal_embellishments(overlay, skirt_points, gown_color)
        
        alpha = config.get('opacity', 0.7)
        return cv2.addWeighted(frame, 1 - alpha, overlay, alpha, 0)
    
    def _add_formal_embellishments(self, overlay: np.ndarray, region_points: np.ndarray, base_color: Tuple[int, int, int]):
        """Add embellishments for premium formal gowns"""
        import random
        
        # Get bounding box
        x_coords = region_points[:, 0]
        y_coords = region_points[:, 1]
        min_x, max_x = np.min(x_coords), np.max(x_coords)
        min_y, max_y = np.min(y_coords), np.max(y_coords)
        
        # Add gradient or beading effect
        embellishment_color = tuple(min(255, c + 40) for c in base_color)
        
        # Create vertical lines for beading effect
        for x in range(min_x, max_x, 20):
            for y in range(min_y, max_y, 15):
                if cv2.pointPolygonTest(region_points, (x, y), False) >= 0:
                    cv2.circle(overlay, (x, y), 1, embellishment_color, -1)
    
    async def _calculate_measurements(self, pose_results, frame_shape: Tuple[int, int, int], scale_factor: float = 1.0) -> Dict[str, float]:
        """Calculate body measurements from pose landmarks with scale compensation"""
        landmarks = pose_results.pose_landmarks.landmark
        h, w, _ = frame_shape
        
        # Convert to pixel coordinates
        points = {}
        for i, landmark in enumerate(landmarks):
            points[i] = (landmark.x * w, landmark.y * h)
        
        measurements = {}
        
        # Shoulder width (compensate for scaling)
        if 11 in points and 12 in points:
            shoulder_width = np.linalg.norm(np.array(points[11]) - np.array(points[12])) / scale_factor
            measurements['shoulder_width'] = shoulder_width
        
        # Torso length (compensate for scaling)
        if 11 in points and 23 in points:
            torso_length = np.linalg.norm(np.array(points[11]) - np.array(points[23])) / scale_factor
            measurements['torso_length'] = torso_length
        
        # Hip width (compensate for scaling)
        if 23 in points and 24 in points:
            hip_width = np.linalg.norm(np.array(points[23]) - np.array(points[24])) / scale_factor
            measurements['hip_width'] = hip_width
        
        # Arm length (compensate for scaling)
        if all(p in points for p in [11, 13, 15]):
            arm_length = (
                np.linalg.norm(np.array(points[11]) - np.array(points[13])) +
                np.linalg.norm(np.array(points[13]) - np.array(points[15]))
            ) / scale_factor
            measurements['arm_length'] = arm_length
        
        return measurements
    
    def _encode_frame(self, frame: np.ndarray) -> str:
        """Encode frame to base64 string"""
        _, buffer = cv2.imencode('.jpg', frame)
        encoded_frame = base64.b64encode(buffer).decode('utf-8')
        return f"data:image/jpeg;base64,{encoded_frame}"
    
    async def get_dress_templates(self) -> List[Dict[str, Any]]:
        """Get available dress templates and configurations"""
        return [
            {
                'id': 'evening_gown_classic',
                'name': 'Classic Evening Gown',
                'type': 'evening_gown',
                'description': 'Elegant floor-length evening gown',
                'config': {
                    'bodice_color': (75, 0, 130),  # Indigo
                    'skirt_color': (123, 104, 238),  # Medium slate blue
                    'opacity': 0.7
                }
            },
            {
                'id': 'wedding_dress_ball',
                'name': 'Ball Gown Wedding Dress',
                'type': 'wedding_dress',
                'description': 'Traditional white ball gown with veil',
                'config': {
                    'include_veil': True,
                    'opacity': 0.8
                }
            },
            {
                'id': 'cocktail_dress_black',
                'name': 'Little Black Dress',
                'type': 'cocktail_dress',
                'description': 'Classic black cocktail dress',
                'config': {
                    'dress_color': (0, 0, 0),
                    'opacity': 0.75
                }
            },
            {
                'id': 'formal_gown_purple',
                'name': 'Purple Formal Gown',
                'type': 'formal_gown',
                'description': 'Elegant purple formal gown',
                'config': {
                    'bodice_color': (128, 0, 128),
                    'skirt_color': (138, 43, 226),
                    'opacity': 0.7
                }
            }
        ]
    
    async def customize_dress(self, template_id: str, customizations: Dict[str, Any]) -> Dict[str, Any]:
        """Customize a dress template with user preferences"""
        templates = await self.get_dress_templates()
        template = next((t for t in templates if t['id'] == template_id), None)
        
        if not template:
            raise ValueError(f"Template {template_id} not found")
        
        # Apply customizations
        custom_config = template['config'].copy()
        custom_config.update(customizations)
        
        return {
            'id': f"{template_id}_custom",
            'name': f"Custom {template['name']}",
            'type': template['type'],
            'description': f"Customized {template['description']}",
            'config': custom_config
        }
    
    def cleanup(self):
        """Clean up resources"""
        if hasattr(self, 'pose_detector'):
            self.pose_detector.close()


# Singleton instance
ar_service = ARDressAugmentationService()
