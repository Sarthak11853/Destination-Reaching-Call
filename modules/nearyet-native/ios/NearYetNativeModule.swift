import CoreLocation
import ExpoModulesCore
import UserNotifications

/// One arrival ring to back up with a system-delivered, location-triggered notification.
struct RegionNotification: Record {
  @Field var identifier: String = ""
  @Field var alarmId: String = ""
  @Field var latitude: Double = 0
  @Field var longitude: Double = 0
  @Field var radius: Double = 100
  @Field var title: String = ""
  @Field var body: String = ""
  @Field var sound: String? = nil
  @Field var categoryIdentifier: String? = nil
}

/// iOS delivers UNLocationNotificationTrigger notifications itself — even when the app
/// was force-quit, and with only "When In Use" location access. NearYet uses them as a
/// safety net behind region monitoring. Identifiers match the app's own arrival
/// notification, so whichever fires first is replaced, never duplicated, by the other.
public class NearYetNativeModule: Module {
  private static let managedPrefix = "arrival:"

  public func definition() -> ModuleDefinition {
    Name("NearYetNative")

    /// Makes the pending location-triggered requests match `regions` exactly.
    /// Never touches time-based requests (e.g. a pending snooze with the same id).
    /// Resolves with the number of backups now scheduled.
    AsyncFunction("syncRegionNotifications") { (regions: [RegionNotification], promise: Promise) in
      let center = UNUserNotificationCenter.current()
      center.getPendingNotificationRequests { pending in
        let wanted = Set(regions.map { $0.identifier })
        var locationTriggered = Set<String>()
        var otherTriggered = Set<String>()
        for request in pending where request.identifier.hasPrefix(Self.managedPrefix) {
          if request.trigger is UNLocationNotificationTrigger {
            locationTriggered.insert(request.identifier)
          } else {
            otherTriggered.insert(request.identifier)
          }
        }
        let stale = locationTriggered.subtracting(wanted)
        if !stale.isEmpty {
          center.removePendingNotificationRequests(withIdentifiers: Array(stale))
        }

        let toAdd = regions.filter { !otherTriggered.contains($0.identifier) }
        if toAdd.isEmpty {
          promise.resolve(0)
          return
        }
        let group = DispatchGroup()
        let lock = NSLock()
        var scheduled = 0
        var failure: Error?
        for region in toAdd {
          group.enter()
          center.add(Self.makeRequest(region)) { error in
            lock.lock()
            if let error = error { failure = failure ?? error } else { scheduled += 1 }
            lock.unlock()
            group.leave()
          }
        }
        group.notify(queue: .main) {
          if let failure = failure, scheduled == 0 {
            promise.reject("ERR_REGION_NOTIFICATION", failure.localizedDescription)
          } else {
            promise.resolve(scheduled)
          }
        }
      }
    }

    /// Removes every location-triggered backup this module manages.
    AsyncFunction("clearRegionNotifications") { (promise: Promise) in
      let center = UNUserNotificationCenter.current()
      center.getPendingNotificationRequests { pending in
        let ids = pending
          .filter { $0.identifier.hasPrefix(Self.managedPrefix) && $0.trigger is UNLocationNotificationTrigger }
          .map { $0.identifier }
        center.removePendingNotificationRequests(withIdentifiers: ids)
        promise.resolve(ids.count)
      }
    }
  }

  private static func makeRequest(_ region: RegionNotification) -> UNNotificationRequest {
    let content = UNMutableNotificationContent()
    content.title = region.title
    content.body = region.body
    // expo-notifications reads local notification data straight from userInfo.
    content.userInfo = ["kind": "arrival", "alarmId": region.alarmId]
    if let category = region.categoryIdentifier { content.categoryIdentifier = category }
    if let sound = region.sound {
      content.sound = UNNotificationSound(named: UNNotificationSoundName(sound))
    } else {
      content.sound = .default
    }
    content.interruptionLevel = .timeSensitive

    let circular = CLCircularRegion(
      center: CLLocationCoordinate2D(latitude: region.latitude, longitude: region.longitude),
      radius: min(region.radius, CLLocationManager().maximumRegionMonitoringDistance),
      identifier: region.identifier
    )
    circular.notifyOnEntry = true
    circular.notifyOnExit = false
    let trigger = UNLocationNotificationTrigger(region: circular, repeats: false)
    return UNNotificationRequest(identifier: region.identifier, content: content, trigger: trigger)
  }
}
