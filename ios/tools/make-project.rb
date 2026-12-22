# Writes Scenapse.xcodeproj from the folders next to it. Only needed if files are added or moved;
# the project in this folder is already generated. Needs Ruby and the xcodeproj gem
# (gem install xcodeproj), the library CocoaPods uses.
#   ruby tools/make-project.rb
require 'xcodeproj'
require 'fileutils'

ROOT = File.expand_path('..', __dir__)
PATH = File.join(ROOT, 'Scenapse.xcodeproj')
FileUtils.rm_rf(PATH)
project = Xcodeproj::Project.new(PATH, false, 56)   # Xcode 14 format; every newer Xcode opens it
main = project.main_group

xcconfig = main.new_file('Config/Scenapse.xcconfig')
project.build_configurations.each do |c|
  c.base_configuration_reference = xcconfig
  c.build_settings['SWIFT_VERSION'] = '5.0'
  c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  c.build_settings['WATCHOS_DEPLOYMENT_TARGET'] = '10.0'
  c.build_settings['ENABLE_USER_SCRIPT_SANDBOXING'] = 'YES'
  c.build_settings['DEAD_CODE_STRIPPING'] = 'YES'
end

def swift_files(dir)
  Dir.glob(File.join(ROOT, dir, '**', '*.swift')).sort.map { |f| f.sub(ROOT + '/', '') }
end

def add_group(main, path)
  path.split('/').reduce(main) do |g, part|
    g.children.find { |c| c.display_name == part && c.isa == 'PBXGroup' } || g.new_group(part, part)
  end
end

def add_file(main, rel)
  g = add_group(main, File.dirname(rel))
  g.new_reference(File.basename(rel))
end

ios = project.new_target(:application, 'Scenapse', :ios, '17.0', nil, :swift)
watch = project.new_target(:application, 'ScenapseWatch', :watchos, '10.0', nil, :swift)

# no framework references: Swift links HealthKit, CoreMotion and the rest from its imports
[ios, watch].each { |t| t.frameworks_build_phase.files.dup.each { |f| f.remove_from_project } }
project.frameworks_group.children.dup.each { |c| c.remove_from_project if c.respond_to?(:path) }

shared = 'Scenapse/Shared/WireShared.swift'
swift_files('Scenapse').each do |rel|
  ref = add_file(main, rel)
  ios.source_build_phase.add_file_reference(ref)
  watch.source_build_phase.add_file_reference(ref) if rel == shared
end
swift_files('ScenapseWatch').each do |rel|
  watch.source_build_phase.add_file_reference(add_file(main, rel))
end

ios.resources_build_phase.add_file_reference(add_file(main, 'Scenapse/Assets.xcassets'))
www = add_file(main, 'Scenapse/www')
www.last_known_file_type = 'folder'          # a folder reference: copied whole, paths kept
ios.resources_build_phase.add_file_reference(www)
# what the app collects and which system calls it needs a reason for; Apple refuses an upload without it
ios.resources_build_phase.add_file_reference(add_file(main, 'Scenapse/PrivacyInfo.xcprivacy'))
add_file(main, 'Scenapse/Info.plist')
add_file(main, 'Scenapse/Scenapse.entitlements')

watch.resources_build_phase.add_file_reference(add_file(main, 'ScenapseWatch/Assets.xcassets'))
watch.resources_build_phase.add_file_reference(add_file(main, 'ScenapseWatch/PrivacyInfo.xcprivacy'))
add_file(main, 'ScenapseWatch/Info.plist')
add_file(main, 'ScenapseWatch/ScenapseWatch.entitlements')

common = {
  'SWIFT_VERSION' => '5.0',
  'CODE_SIGN_STYLE' => 'Automatic',
  'DEVELOPMENT_TEAM' => '',
  'GENERATE_INFOPLIST_FILE' => 'YES',
  'ASSETCATALOG_COMPILER_APPICON_NAME' => 'AppIcon',
  'ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME' => 'AccentColor',
  'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks'],
  'SWIFT_EMIT_LOC_STRINGS' => 'NO',
  'ENABLE_PREVIEWS' => 'NO',
}
ios.build_configurations.each do |c|
  s = c.build_settings
  s.delete('CLANG_ENABLE_OBJC_WEAK')
  s.merge!(common)
  s.merge!(
    'PRODUCT_NAME' => 'Scenapse',
    'PRODUCT_BUNDLE_IDENTIFIER' => '$(BUNDLE_PREFIX)',
    'INFOPLIST_FILE' => 'Scenapse/Info.plist',
    'INFOPLIST_KEY_UIApplicationSceneManifest_Generation' => 'YES',
    'INFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents' => 'YES',
    'INFOPLIST_KEY_LSApplicationCategoryType' => 'public.app-category.entertainment',
    'CODE_SIGN_ENTITLEMENTS' => 'Scenapse/Scenapse.entitlements',
    'SDKROOT' => 'iphoneos',
    'SUPPORTED_PLATFORMS' => 'iphoneos iphonesimulator',
    'SUPPORTS_MACCATALYST' => 'NO',
    'SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD' => 'NO',
    'SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD' => 'NO',
    'TARGETED_DEVICE_FAMILY' => '1',
    'IPHONEOS_DEPLOYMENT_TARGET' => '17.0',
  )
end
watch.build_configurations.each do |c|
  s = c.build_settings
  s.delete('ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES')
  s.merge!(common)
  s.merge!(
    'PRODUCT_NAME' => 'ScenapseWatch',
    'PRODUCT_BUNDLE_IDENTIFIER' => '$(BUNDLE_PREFIX).watchkitapp',
    'INFOPLIST_FILE' => 'ScenapseWatch/Info.plist',
    'CODE_SIGN_ENTITLEMENTS' => 'ScenapseWatch/ScenapseWatch.entitlements',
    'SDKROOT' => 'watchos',
    'SUPPORTED_PLATFORMS' => 'watchos watchsimulator',
    'TARGETED_DEVICE_FAMILY' => '4',
    'WATCHOS_DEPLOYMENT_TARGET' => '10.0',
    'SKIP_INSTALL' => 'YES',
  )
end

# the watch app travels inside the iPhone app
embed = ios.new_copy_files_build_phase('Embed Watch Content')
embed.dst_subfolder_spec = '16'
embed.dst_path = '$(CONTENTS_FOLDER_PATH)/Watch'
bf = embed.add_file_reference(watch.product_reference, true)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
ios.add_dependency(watch)

attrs = project.root_object.attributes
attrs['LastSwiftUpdateCheck'] = '1600'
attrs['LastUpgradeCheck'] = '1600'
attrs['BuildIndependentTargetsInParallel'] = '1'
attrs['TargetAttributes'] = {
  ios.uuid => { 'CreatedOnToolsVersion' => '16.0' },
  watch.uuid => { 'CreatedOnToolsVersion' => '16.0' },
}
project.root_object.development_region = 'en'
project.root_object.known_regions = ['en', 'Base']
project.sort(groups_position: :above)
project.save

# shared schemes, so Harrish sees "Scenapse" and "ScenapseWatch" in the scheme menu right away
[[ios, 'Scenapse'], [watch, 'ScenapseWatch']].each do |t, name|
  sc = Xcodeproj::XCScheme.new
  sc.configure_with_targets(t, nil, launch_target: true)
  sc.save_as(PATH, name, true)
end
puts "wrote #{PATH}"
