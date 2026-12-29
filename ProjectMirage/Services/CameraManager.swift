import AVFoundation
import SwiftUI
import UIKit

/// Manages AVFoundation camera permissions, capture session lifecycle, and photo capture.
@MainActor
public final class CameraManager: NSObject, ObservableObject {
    @Published public private(set) var authorizationStatus: AVAuthorizationStatus
    @Published public private(set) var capturedImage: UIImage?
    @Published public private(set) var isSessionRunning: Bool = false
    @Published public private(set) var isCapturing: Bool = false
    @Published public var cameraPosition: AVCaptureDevice.Position = .back
    @Published public private(set) var errorMessage: String?

    public let session = AVCaptureSession()

    private let photoOutput = AVCapturePhotoOutput()
    private let sessionQueue = DispatchQueue(label: "com.projectmirage.camera.session", qos: .userInitiated)
    private var isConfigured = false

    public override init() {
        self.authorizationStatus = AVCaptureDevice.authorizationStatus(for: .video)
        super.init()
    }

    /// Checks camera authorization, requests access if undetermined, and starts the capture session.
    public func checkPermissionsAndStart() {
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        authorizationStatus = status

        switch status {
        case .authorized:
            configureAndStartSession()
        case .notDetermined:
            Task {
                let granted = await requestPermission()
                if granted {
                    configureAndStartSession()
                }
            }
        case .denied, .restricted:
            errorMessage = "Camera access is required to photograph the spectator's palm. Enable it in Settings."
        @unknown default:
            errorMessage = "Camera access status is unavailable."
        }
    }

    /// Requests camera permission asynchronously.
    public func requestPermission() async -> Bool {
        let granted = await AVCaptureDevice.requestAccess(for: .video)
        authorizationStatus = AVCaptureDevice.authorizationStatus(for: .video)
        if !granted {
            errorMessage = "Camera permission was denied."
        }
        return granted
    }

    /// Starts the AVCaptureSession if authorized.
    public func startSession() {
        guard authorizationStatus == .authorized else { return }
        configureAndStartSession()
    }

    /// Stops the AVCaptureSession.
    public func stopSession() {
        sessionQueue.async { [weak self] in
            guard let self, self.session.isRunning else { return }
            self.session.stopRunning()
            Task { @MainActor in
                self.isSessionRunning = false
            }
        }
    }

    /// Captures a high-resolution still photograph preserving native sensor aspect ratio.
    public func capturePhoto() {
        guard authorizationStatus == .authorized, isSessionRunning, !isCapturing else { return }
        isCapturing = true
        errorMessage = nil

        let settings = AVCapturePhotoSettings()
        settings.photoQualityPrioritization = .quality

        if let connection = photoOutput.connection(with: .video), connection.isVideoRotationAngleSupported(90) {
            connection.videoRotationAngle = 90
        }

        photoOutput.capturePhoto(with: settings, delegate: self)
    }

    /// Clears the current captured photo and resumes the live camera preview.
    public func retake() {
        capturedImage = nil
        errorMessage = nil
        startSession()
    }

    /// Switches between front and rear cameras.
    public func switchCamera() {
        cameraPosition = (cameraPosition == .back) ? .front : .back
        isConfigured = false
        configureAndStartSession()
    }

    /// Sets or clears the captured image externally.
    public func setCapturedImage(_ image: UIImage?) {
        capturedImage = image
    }

    private func configureAndStartSession() {
        let position = cameraPosition
        sessionQueue.async { [weak self] in
            guard let self else { return }
            if !self.isConfigured {
                self.session.beginConfiguration()
                self.session.sessionPreset = .photo

                for input in self.session.inputs {
                    self.session.removeInput(input)
                }

                guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position),
                      let input = try? AVCaptureDeviceInput(device: device),
                      self.session.canAddInput(input) else {
                    self.session.commitConfiguration()
                    Task { @MainActor in
                        self.errorMessage = "Unable to access the selected camera."
                    }
                    return
                }

                self.session.addInput(input)

                if !self.session.outputs.contains(self.photoOutput), self.session.canAddOutput(self.photoOutput) {
                    self.session.addOutput(self.photoOutput)
                    self.photoOutput.maxPhotoQualityPrioritization = .quality
                }

                self.session.commitConfiguration()
                self.isConfigured = true
            }

            if !self.session.isRunning {
                self.session.startRunning()
            }

            Task { @MainActor in
                self.isSessionRunning = self.session.isRunning
            }
        }
    }
}

extension CameraManager: AVCapturePhotoCaptureDelegate {
    nonisolated public func photoOutput(
        _ output: AVCapturePhotoOutput,
        didFinishProcessingPhoto photo: AVCapturePhoto,
        error: Error?
    ) {
        if let error {
            Task { @MainActor in
                self.isCapturing = false
                self.errorMessage = "Capture failed: \(error.localizedDescription)"
            }
            return
        }

        guard let data = photo.fileDataRepresentation(),
              let image = UIImage(data: data) else {
            Task { @MainActor in
                self.isCapturing = false
                self.errorMessage = "Could not decode captured photograph."
            }
            return
        }

        Task { @MainActor in
            self.capturedImage = image
            self.isCapturing = false
            self.stopSession()
        }
    }
}

/// SwiftUI wrapper for `AVCaptureVideoPreviewLayer`.
public struct CameraPreviewView: UIViewRepresentable {
    public let session: AVCaptureSession

    public init(session: AVCaptureSession) {
        self.session = session
    }

    public func makeUIView(context: Context) -> PreviewUIView {
        let view = PreviewUIView()
        view.previewLayer.session = session
        view.previewLayer.videoGravity = .resizeAspectFill
        return view
    }

    public func updateUIView(_ uiView: PreviewUIView, context: Context) {
        if uiView.previewLayer.session !== session {
            uiView.previewLayer.session = session
        }
    }

    public final class PreviewUIView: UIView {
        override public class var layerClass: AnyClass {
            AVCaptureVideoPreviewLayer.self
        }

        public var previewLayer: AVCaptureVideoPreviewLayer {
            // swiftlint:disable:next force_cast
            layer as! AVCaptureVideoPreviewLayer
        }
    }
}
