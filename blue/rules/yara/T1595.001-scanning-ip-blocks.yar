rule hp_T1595_001_mass_scanner_binary
{
    meta:
        description = "High-rate internet scanner binary or its output log"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1595/001/"
        technique = "T1595.001"
        scope = "file"
        severity = "medium"
    strings:
        $z1 = "zmap" ascii wide nocase
        $z2 = "ZMap scanner" ascii
        $m1 = "masscan" ascii wide nocase
        $l1 = "saddr, daddr, sport, dport" ascii
        $l2 = "rate = " ascii nocase
    condition:
        1 of ($z1, $z2, $m1) and (1 of ($l*) or uint16(0) == 0x5a4d)
}

/*
  Mass scanners are small binaries or logs with a fixed header; both are easy to
  recognise and neither belongs on a corporate endpoint.

  Tuning
  - An authorised external assessment team will have these. Handle it by ticket
    and host scope, then check the ticket is still open.
  - The control is exposure: if the port is not published, the sweep finds nothing.
*/
