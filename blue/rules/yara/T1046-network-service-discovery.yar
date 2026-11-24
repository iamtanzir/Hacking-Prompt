rule hp_T1046_discovery_tool_artefacts
{
    meta:
        description = "Discovery tool banners and report headers from internal sweeps"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1046/"
        technique = "T1046"
        scope = "file"
        severity = "medium"
    strings:
        $n1 = "Nmap scan report for" ascii
        $n2 = "Starting Nmap" ascii
        $a1 = "Advanced IP Scanner" ascii wide
        $a2 = "arp-scan" ascii
        $a3 = "netscan.exe" ascii wide nocase
    condition:
        (1 of ($n*) and 1 of ($a*)) or 2 of them
}

/*
  Report headers survive in shared drives, ticket attachments and temp folders
  long after the sweep, which is often the first place a sweep is visible.

  Tuning
  - Assessment teams produce these files on purpose. Scope the scan to user
    writable paths on non-assessment hosts, or file the hit as an inventory item.
*/
