import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

class PickedImagePayload {
  final String fileName;
  final String mimeType;
  final String dataUrl;
  final int sizeBytes;

  const PickedImagePayload({
    required this.fileName,
    required this.mimeType,
    required this.dataUrl,
    required this.sizeBytes,
  });
}

class MediaHelper {
  static final ImagePicker _picker = ImagePicker();

  static Future<PickedImagePayload?> pickImageDataUrl(
    BuildContext context, {
    double maxWidth = 1024,
    double maxHeight = 1024,
    int imageQuality = 72,
  }) async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 8),
            const Text(
              'Select Image Source',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Take Photo with Camera'),
              onTap: () => Navigator.pop(ctx, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choose from Gallery'),
              onTap: () => Navigator.pop(ctx, ImageSource.gallery),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
    if (source == null) return null;

    final file = await _picker.pickImage(
      source: source,
      maxWidth: maxWidth,
      maxHeight: maxHeight,
      imageQuality: imageQuality,
    );
    if (file == null) return null;

    final bytes = await file.readAsBytes();
    final lower = file.name.toLowerCase();
    final mime = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
    final b64 = base64Encode(bytes);
    return PickedImagePayload(
      fileName: file.name.isNotEmpty ? file.name : 'photo.jpg',
      mimeType: mime,
      dataUrl: 'data:$mime;base64,$b64',
      sizeBytes: bytes.length,
    );
  }
}
