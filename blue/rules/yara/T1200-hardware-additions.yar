rule hp_T1200_hid_attack_firmware
{
    meta:
        description = "Firmware or script for a device that presents as a keyboard"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1200/"
        technique = "T1200"
        scope = "file"
        severity = "medium"
    strings:
        $r1 = "Rubber Ducky" ascii wide nocase
        $r2 = "DuckyScript" ascii wide nocase
        $r3 = "USB_Rubber_Ducky" ascii wide nocase
        $d1 = "digispark" ascii wide nocase
        $b1 = "BadUSB" ascii wide nocase
    condition:
        any of them
}

/*
  HID attack tooling ships scripts and firmware images with recognisable names.
  On a managed estate none of these have a reason to exist.

  Tuning
  - Test equipment for an authorised assessment is the expected false positive.
    Keep the rule and handle it through the assessment ticket.
  - This is the weaker half of the control: device-class allowlisting and port
    control prevent the device from appearing at all.
*/
