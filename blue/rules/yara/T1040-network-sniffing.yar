rule hp_T1040_packet_capture_binary
{
    meta:
        description = "Binary linked against a packet-capture library and opening a live interface"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1040/"
        technique = "T1040"
        scope = "file"
        severity = "medium"
    strings:
        $api1 = "pcap_open_live"
        $api2 = "pcap_next_ex"
        $api3 = "pcap_compile"
        $api4 = "pcap_setfilter"
        $lib1 = "WinPcap" ascii wide
        $lib2 = "npcap" ascii wide nocase
    condition:
        uint16(0) == 0x5a4d and 3 of ($api*) and 1 of ($lib*)
}

/*
  A capture binary has to import the capture API; that import is stable across
  forks and renames in a way the executable name is not.

  Tuning
  - Every vendor agent that collects network telemetry will match. Keep an
    allowlist by hash of the sanctioned builds instead of excluding the rule.
  - The companion control is technical: encrypted management protocols, switch
    port security and no hubs. A capture on a switched network should see almost
    nothing worth having.
*/
