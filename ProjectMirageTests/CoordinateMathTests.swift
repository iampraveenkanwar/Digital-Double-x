import XCTest
@testable import ProjectMirage

final class CoordinateMathTests: XCTestCase {

    private let accuracy: CGFloat = 0.0001

    // MARK: - Aspect-Fit & Aspect-Fill Rects

    func testRenderedImageRectLandscapeInPortraitFit() {
        // 4000x2000 (2:1 landscape) inside 390x844 (iPhone portrait)
        let imageSize = CGSize(width: 4000, height: 2000)
        let viewSize = CGSize(width: 390, height: 844)

        let rect = CoordinateMath.renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: .fit
        )

        XCTAssertEqual(rect.width, 390, accuracy: accuracy)
        XCTAssertEqual(rect.height, 195, accuracy: accuracy)
        XCTAssertEqual(rect.minX, 0, accuracy: accuracy)
        XCTAssertEqual(rect.minY, (844 - 195) * 0.5, accuracy: accuracy)
    }

    func testRenderedImageRectPortraitInLandscapeFit() {
        // 1500x3000 (1:2 portrait) inside 844x390 (landscape)
        let imageSize = CGSize(width: 1500, height: 3000)
        let viewSize = CGSize(width: 844, height: 390)

        let rect = CoordinateMath.renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: .fit
        )

        XCTAssertEqual(rect.height, 390, accuracy: accuracy)
        XCTAssertEqual(rect.width, 195, accuracy: accuracy)
        XCTAssertEqual(rect.minY, 0, accuracy: accuracy)
        XCTAssertEqual(rect.minX, (844 - 195) * 0.5, accuracy: accuracy)
    }

    func testRenderedImageRectAspectFill() {
        let imageSize = CGSize(width: 4000, height: 2000)
        let viewSize = CGSize(width: 400, height: 800)

        let rect = CoordinateMath.renderedImageRect(
            imageSize: imageSize,
            viewSize: viewSize,
            contentMode: .fill
        )

        XCTAssertEqual(rect.height, 800, accuracy: accuracy)
        XCTAssertEqual(rect.width, 1600, accuracy: accuracy)
        XCTAssertEqual(rect.minX, -600, accuracy: accuracy)
        XCTAssertEqual(rect.minY, 0, accuracy: accuracy)
    }

    func testRenderedImageRectZeroSizesReturnZero() {
        XCTAssertEqual(
            CoordinateMath.renderedImageRect(imageSize: .zero, viewSize: CGSize(width: 390, height: 844)),
            .zero
        )
        XCTAssertEqual(
            CoordinateMath.renderedImageRect(imageSize: CGSize(width: 100, height: 100), viewSize: .zero),
            .zero
        )
    }

    // MARK: - Round-Trip Mapping

    func testRoundTripNormalizedToViewToNormalizedPortrait() {
        let imageSize = CGSize(width: 3024, height: 4032) // 3:4 portrait
        let viewSize = CGSize(width: 393, height: 852)
        let samples = [
            CGPoint(x: 0.0, y: 0.0),
            CGPoint(x: 0.25, y: 0.63),
            CGPoint(x: 0.5, y: 0.5),
            CGPoint(x: 0.87, y: 0.14),
            CGPoint(x: 1.0, y: 1.0)
        ]

        for original in samples {
            let viewPoint = CoordinateMath.viewPoint(
                from: original,
                imageSize: imageSize,
                viewSize: viewSize,
                contentMode: .fit
            )
            let roundTrip = CoordinateMath.normalizedPoint(
                from: viewPoint,
                imageSize: imageSize,
                viewSize: viewSize,
                contentMode: .fit
            )

            XCTAssertEqual(roundTrip.x, original.x, accuracy: accuracy)
            XCTAssertEqual(roundTrip.y, original.y, accuracy: accuracy)
        }
    }

    func testRoundTripTapToNormalizedToViewLandscape() {
        let context = MagicEffectContext(
            imageSize: CGSize(width: 4032, height: 3024),
            canvasSize: CGSize(width: 430, height: 932),
            contentMode: .fit
        )

        let rect = CoordinateMath.renderedImageRect(
            imageSize: context.imageSize,
            viewSize: context.canvasSize,
            contentMode: context.contentMode
        )
        let tapInImage = CGPoint(
            x: rect.minX + rect.width * 0.42,
            y: rect.minY + rect.height * 0.71
        )

        let normalized = CoordinateMath.normalizedPoint(from: tapInImage, context: context)
        let mappedBack = CoordinateMath.viewPoint(from: normalized, context: context)

        XCTAssertEqual(mappedBack.x, tapInImage.x, accuracy: accuracy)
        XCTAssertEqual(mappedBack.y, tapInImage.y, accuracy: accuracy)
    }

    func testNormalizedPointClampsOutsideImageBounds() {
        let imageSize = CGSize(width: 4000, height: 2000)
        let viewSize = CGSize(width: 400, height: 800)

        // Top-left corner of view is in the letterbox bar above the 2:1 image
        let outsideTap = CGPoint(x: 200, y: 10)
        XCTAssertFalse(
            CoordinateMath.isPointInsideImage(outsideTap, imageSize: imageSize, viewSize: viewSize)
        )

        let clamped = CoordinateMath.normalizedPoint(
            from: outsideTap,
            imageSize: imageSize,
            viewSize: viewSize,
            clamp: true
        )
        XCTAssertEqual(clamped.x, 0.5, accuracy: accuracy)
        XCTAssertEqual(clamped.y, 0.0, accuracy: accuracy)

        let unclamped = CoordinateMath.normalizedPoint(
            from: outsideTap,
            imageSize: imageSize,
            viewSize: viewSize,
            clamp: false
        )
        XCTAssertLessThan(unclamped.y, 0.0)
    }

    func testMarkPointSizeScalesWithShorterRenderedSide() {
        let size = CoordinateMath.markPointSize(
            normalizedFraction: 0.1,
            imageSize: CGSize(width: 2000, height: 4000),
            viewSize: CGSize(width: 400, height: 800),
            contentMode: .fit
        )
        // Rendered rect is 400x800, shorter side is 400 -> 10% = 40
        XCTAssertEqual(size, 40.0, accuracy: accuracy)
    }

    // MARK: - Multi-Waypoint Interpolation & Easing

    func testInterpolateWaypointsEndpointsAndMidpoint() {
        let waypoints = [
            CGPoint(x: 0.0, y: 0.0),
            CGPoint(x: 0.5, y: 0.0),
            CGPoint(x: 0.5, y: 1.0)
        ]

        let start = CoordinateMath.interpolateWaypoints(waypoints, progress: 0.0)
        let mid = CoordinateMath.interpolateWaypoints(waypoints, progress: 0.5)
        let end = CoordinateMath.interpolateWaypoints(waypoints, progress: 1.0)

        XCTAssertEqual(start.x, 0.0, accuracy: accuracy)
        XCTAssertEqual(start.y, 0.0, accuracy: accuracy)
        XCTAssertEqual(mid.x, 0.5, accuracy: accuracy)
        XCTAssertEqual(mid.y, 0.0, accuracy: accuracy)
        XCTAssertEqual(end.x, 0.5, accuracy: accuracy)
        XCTAssertEqual(end.y, 1.0, accuracy: accuracy)
    }

    func testArcLengthInterpolateConstantSpeed() {
        // Segment 1 length = 0.2, Segment 2 length = 0.6, Total = 0.8
        let waypoints = [
            CGPoint(x: 0.0, y: 0.0),
            CGPoint(x: 0.2, y: 0.0),
            CGPoint(x: 0.8, y: 0.0)
        ]

        let total = CoordinateMath.pathLength(waypoints: waypoints)
        XCTAssertEqual(total, 0.8, accuracy: accuracy)

        // Halfway by arc length (0.4) should land at x = 0.4
        let halfway = CoordinateMath.arcLengthInterpolate(waypoints: waypoints, progress: 0.5)
        XCTAssertEqual(halfway.x, 0.4, accuracy: accuracy)
        XCTAssertEqual(halfway.y, 0.0, accuracy: accuracy)
    }

    func testEasingFunctionsBoundaries() {
        XCTAssertEqual(CoordinateMath.easeInOutCubic(0.0), 0.0, accuracy: 0.0001)
        XCTAssertEqual(CoordinateMath.easeInOutCubic(0.5), 0.5, accuracy: 0.0001)
        XCTAssertEqual(CoordinateMath.easeInOutCubic(1.0), 1.0, accuracy: 0.0001)

        XCTAssertEqual(CoordinateMath.easeOutCubic(0.0), 0.0, accuracy: 0.0001)
        XCTAssertEqual(CoordinateMath.easeOutCubic(1.0), 1.0, accuracy: 0.0001)
        XCTAssertGreaterThan(CoordinateMath.easeOutCubic(0.5), 0.5)

        XCTAssertEqual(CoordinateMath.easeInCubic(0.0), 0.0, accuracy: 0.0001)
        XCTAssertEqual(CoordinateMath.easeInCubic(1.0), 1.0, accuracy: 0.0001)
        XCTAssertLessThan(CoordinateMath.easeInCubic(0.5), 0.5)
    }
}
