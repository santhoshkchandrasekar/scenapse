import Foundation
import CoreBluetooth

/// Bluetooth heart-rate sensors (standard Heart Rate service 0x180D): chest straps such as Polar,
/// Garmin and Wahoo, and watches with a heart-rate broadcast mode. Same as the Android app.
/// On iPhone a sensor is known by a UUID iOS assigns, not by its Bluetooth address.
final class HeartRateStrap: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    static let shared = HeartRateStrap()

    static let hrService = CBUUID(string: "180D")
    static let hrMeasurement = CBUUID(string: "2A37")

    private let bq = DispatchQueue(label: "app.scenapse.ble")
    private var cm: CBCentralManager?
    private var scanning = false
    private var scanWanted = false
    private var found: [UUID: String] = [:]
    private var scanDone: (([[String: String]], String?) -> Void)?
    private var peripheral: CBPeripheral?
    private var wantConnect = false

    /// bpm, beat-to-beat intervals (ms), contact (0 not supported, 1 no contact, 2 contact)
    var onReading: ((Int, [Int], Int) -> Void)?
    /// state (off | connecting | on | lost), optional note for the viewer
    var onState: ((String, String?) -> Void)?

    private static let idDefault = "hrId"
    private static let nameDefault = "hrName"

    static var savedId: UUID? {
        guard let s = UserDefaults.standard.string(forKey: idDefault) else { return nil }
        return UUID(uuidString: s)
    }

    static var savedName: String { UserDefaults.standard.string(forKey: nameDefault) ?? "" }

    static func save(id: String, name: String) -> Bool {
        guard UUID(uuidString: id) != nil else { return false }
        UserDefaults.standard.set(id, forKey: idDefault)
        UserDefaults.standard.set(name.isEmpty ? "Heart-rate sensor" : name, forKey: nameDefault)
        return true
    }

    static func forget() {
        UserDefaults.standard.removeObject(forKey: idDefault)
        UserDefaults.standard.removeObject(forKey: nameDefault)
    }

    private func manager() -> CBCentralManager {
        if let cm = cm { return cm }
        let m = CBCentralManager(delegate: self, queue: bq)   // first use shows the Bluetooth permission prompt
        cm = m
        return m
    }

    // MARK: scan (8 s), for the "Add" button

    func scan(done: @escaping ([[String: String]], String?) -> Void) {
        bq.async {
            if self.scanning || self.scanDone != nil { done([], "Already looking."); return }
            self.found = [:]
            self.scanDone = done
            self.scanWanted = true
            let m = self.manager()
            switch m.state {
            case .poweredOn: self.beginScan(m)
            case .unknown, .resetting: break   // centralManagerDidUpdateState starts it
            default: self.centralManagerDidUpdateState(m)
            }
        }
    }

    private func beginScan(_ m: CBCentralManager) {
        scanWanted = false
        scanning = true
        m.scanForPeripherals(withServices: [HeartRateStrap.hrService], options: nil)
        bq.asyncAfter(deadline: .now() + 8) {
            m.stopScan()
            self.scanning = false
            var list: [[String: String]] = []
            for (id, name) in self.found { list.append(["address": id.uuidString, "name": name]) }
            list.sort { ($0["name"] ?? "") < ($1["name"] ?? "") }
            self.scanDone?(list, nil)
            self.scanDone = nil
        }
    }

    private func failScan(_ why: String) {
        guard scanWanted else { return }
        scanWanted = false
        scanDone?([], why)
        scanDone = nil
    }

    // MARK: record

    func connectSaved() {
        bq.async {
            guard let id = HeartRateStrap.savedId else { return }
            self.wantConnect = true
            let m = self.manager()
            self.onState?("connecting", nil)
            if m.state == .poweredOn { self.connect(m, id) }
        }
    }

    private func connect(_ m: CBCentralManager, _ id: UUID) {
        guard let p = m.retrievePeripherals(withIdentifiers: [id]).first else {
            onState?("lost", "The heart-rate sensor was not found. Wear it and add it again.")
            return
        }
        peripheral = p
        p.delegate = self
        m.connect(p, options: nil)   // no timeout: iOS keeps trying until the sensor is in range
    }

    func disconnect() {
        bq.async {
            self.wantConnect = false
            if let p = self.peripheral { self.cm?.cancelPeripheralConnection(p) }
            self.peripheral = nil
            self.onReading = nil
            self.onState = nil
        }
    }

    // MARK: CBCentralManagerDelegate

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        switch central.state {
        case .poweredOn:
            if scanWanted { beginScan(central) }
            if wantConnect, peripheral == nil, let id = HeartRateStrap.savedId { connect(central, id) }
        case .poweredOff:
            failScan("Turn Bluetooth on first.")
            if wantConnect { onState?("lost", "Bluetooth is off, so the heart-rate sensor is not recording.") }
        case .unauthorized:
            failScan("Bluetooth is not allowed for Scenapse. Settings > Scenapse > Bluetooth.")
            if wantConnect { onState?("lost", "Bluetooth is not allowed for Scenapse.") }
        case .unsupported:
            failScan("This iPhone has no Bluetooth LE.")
        default:
            break
        }
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                        advertisementData: [String: Any], rssi RSSI: NSNumber) {
        let name = (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? peripheral.name ?? "Heart-rate sensor"
        found[peripheral.identifier] = name
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.discoverServices([HeartRateStrap.hrService])
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        onState?("lost", nil)
        if wantConnect { central.connect(peripheral, options: nil) }
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        if wantConnect {
            onState?("lost", nil)
            central.connect(peripheral, options: nil)   // reconnects by itself if the strap drops out mid-film
        }
    }

    // MARK: CBPeripheralDelegate

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard let s = peripheral.services?.first(where: { $0.uuid == HeartRateStrap.hrService }) else {
            onState?("lost", "That device does not send standard heart rate.")
            return
        }
        peripheral.discoverCharacteristics([HeartRateStrap.hrMeasurement], for: s)
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard let c = service.characteristics?.first(where: { $0.uuid == HeartRateStrap.hrMeasurement }) else {
            onState?("lost", "That device does not send standard heart rate.")
            return
        }
        peripheral.setNotifyValue(true, for: c)
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard characteristic.uuid == HeartRateStrap.hrMeasurement, let v = characteristic.value,
              let r = HeartRateStrap.parse(v) else { return }
        onReading?(r.bpm, r.rr, r.contact)
    }

    /// Heart Rate Measurement (0x2A37): flags, 8 or 16 bit bpm, optional energy, optional RR in 1/1024 s.
    static func parse(_ d: Data) -> (bpm: Int, contact: Int, rr: [Int])? {
        let b = [UInt8](d)
        guard b.count >= 2 else { return nil }
        let flags = b[0]
        var i = 1
        var bpm = 0
        if flags & 0x01 != 0 {
            guard b.count >= 3 else { return nil }
            bpm = Int(b[1]) | (Int(b[2]) << 8)
            i = 3
        } else {
            bpm = Int(b[1])
            i = 2
        }
        let contact = (flags & 0x04) != 0 ? ((flags & 0x02) != 0 ? 2 : 1) : 0
        if flags & 0x08 != 0 { i += 2 }
        var rr: [Int] = []
        if flags & 0x10 != 0 {
            while i + 1 < b.count {
                let v = Int(b[i]) | (Int(b[i + 1]) << 8)
                rr.append(Int((Double(v) * 1000.0 / 1024.0).rounded()))
                i += 2
            }
        }
        return (bpm, contact, rr)
    }
}
