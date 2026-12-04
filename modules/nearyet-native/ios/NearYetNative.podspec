Pod::Spec.new do |s|
  s.name           = 'NearYetNative'
  s.version        = '1.0.0'
  s.summary        = 'NearYet native helpers (iOS location-triggered backup alerts)'
  s.description    = 'Schedules UNLocationNotificationTrigger requests that the system delivers even if the app is not running.'
  s.license        = 'MIT'
  s.author         = 'NearYet'
  s.homepage       = 'https://example.invalid/nearyet'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreLocation', 'UserNotifications'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
