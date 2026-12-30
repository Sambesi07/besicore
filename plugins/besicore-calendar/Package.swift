// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BesicoreCalendar",
    platforms: [.iOS(.v16)],
    products: [
        .library(name: "BesicoreCalendar", targets: ["BesiCalendarPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")
    ],
    targets: [
        .target(
            name: "BesiCalendarPlugin",
            dependencies: [.product(name: "Capacitor", package: "capacitor")],
            path: "ios/Sources/BesiCalendarPlugin")
    ]
)
