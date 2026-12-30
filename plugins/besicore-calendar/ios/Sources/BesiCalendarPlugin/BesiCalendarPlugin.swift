import Capacitor
import EventKit
import Foundation
import UIKit

/// Liest Termine aus dem iPhone-Kalender. Das Plugin enthält bewusst keine Funktion,
/// die Termine anlegt, ändert oder löscht.
@objc(BesiCalendarPlugin)
public class BesiCalendarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BesiCalendarPlugin"
    public let jsName = "BesiCalendar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "askPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listCalendars", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listEvents", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    private let store = EKEventStore()
    private var observer: NSObjectProtocol?

    override public func load() {
        observer = NotificationCenter.default.addObserver(
            forName: .EKEventStoreChanged, object: store, queue: .main
        ) { [weak self] _ in
            self?.notifyListeners("calendarChanged", data: [:])
        }
    }

    deinit {
        if let observer = observer {
            NotificationCenter.default.removeObserver(observer)
        }
    }

    // MARK: - Berechtigung

    private var status: String {
        let current = EKEventStore.authorizationStatus(for: .event)
        if #available(iOS 17.0, *) {
            switch current {
            case .fullAccess: return "granted"
            case .notDetermined: return "prompt"
            default: return "denied" // auch „nur hinzufügen“ reicht zum Lesen nicht
            }
        }
        switch current {
        case .authorized: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }

    @objc func getPermission(_ call: CAPPluginCall) {
        call.resolve(["status": status])
    }

    @objc func askPermission(_ call: CAPPluginCall) {
        let finish: (Bool, Error?) -> Void = { [weak self] _, error in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if let error = error {
                    call.reject("Kalenderzugriff konnte nicht angefragt werden", nil, error)
                    return
                }
                self.store.reset()
                call.resolve(["status": self.status])
            }
        }
        if #available(iOS 17.0, *) {
            store.requestFullAccessToEvents(completion: finish)
        } else {
            store.requestAccess(to: .event, completion: finish)
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("Einstellungen nicht verfügbar")
                return
            }
            UIApplication.shared.open(url) { _ in call.resolve() }
        }
    }

    // MARK: - Lesen

    @objc func listCalendars(_ call: CAPPluginCall) {
        guard status == "granted" else {
            call.reject("Kein Kalenderzugriff", "NO_PERMISSION")
            return
        }
        let calendars = store.calendars(for: .event)
            .sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
            .map { calendar -> [String: Any] in
                [
                    "id": calendar.calendarIdentifier,
                    "title": calendar.title,
                    "source": calendar.source?.title ?? "",
                    "color": hex(calendar.cgColor)
                ]
            }
        call.resolve(["calendars": calendars])
    }

    @objc func listEvents(_ call: CAPPluginCall) {
        guard status == "granted" else {
            call.reject("Kein Kalenderzugriff", "NO_PERMISSION")
            return
        }
        guard let start = date(call.getString("start")), let end = date(call.getString("end")), start < end else {
            call.reject("Ungültiger Zeitraum")
            return
        }
        // Ohne Auswahl werden alle Kalender gelesen, bei leerer Auswahl keiner.
        var selection: [EKCalendar]?
        if let ids = call.getArray("calendarIds") as? [String] {
            let chosen = store.calendars(for: .event).filter { ids.contains($0.calendarIdentifier) }
            if chosen.isEmpty {
                call.resolve(["events": [[String: Any]]()])
                return
            }
            selection = chosen
        }
        let predicate = store.predicateForEvents(withStart: start, end: end, calendars: selection)
        let events = store.events(matching: predicate)
            .filter { $0.status != .canceled && $0.startDate < end && ($0.endDate > start || $0.startDate >= start) }
            .map { event -> [String: Any] in
                [
                    "id": event.eventIdentifier ?? UUID().uuidString,
                    "title": event.title ?? "Ohne Titel",
                    "start": formatter.string(from: event.startDate),
                    "end": formatter.string(from: event.endDate),
                    "allDay": event.isAllDay,
                    "calendarId": event.calendar?.calendarIdentifier ?? "",
                    "calendarTitle": event.calendar?.title ?? "",
                    "color": hex(event.calendar?.cgColor)
                ]
            }
        call.resolve(["events": events])
    }

    // MARK: - Hilfen

    /// JavaScript liefert und erwartet Zeitpunkte mit Millisekunden.
    private let formatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    private func date(_ value: String?) -> Date? {
        guard let value = value else { return nil }
        return formatter.date(from: value)
    }

    private func hex(_ color: CGColor?) -> String {
        guard let color = color else { return "#929A94" }
        var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
        guard UIColor(cgColor: color).getRed(&red, green: &green, blue: &blue, alpha: &alpha) else { return "#929A94" }
        let byte: (CGFloat) -> Int = { Int((min(max($0, 0), 1) * 255).rounded()) }
        return String(format: "#%02X%02X%02X", byte(red), byte(green), byte(blue))
    }
}
