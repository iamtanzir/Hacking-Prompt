rule hp_T1071_beacon_payload_strings
{
    meta:
        description = "Beacon stage markers and default URIs from C2 frameworks"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1071/"
        technique = "T1071"
        scope = "file, memory"
        severity = "high"
    strings:
        $c1 = "windows/beacon_https" ascii
        $c2 = "windows/beacon_http" ascii
        $c3 = "ReflectiveLoader" ascii
        $c4 = "beacon.dll" ascii wide nocase
        $c5 = "meterpreter" ascii wide nocase
        $c6 = "/submit.php?id=" ascii
    condition:
        uint16(0) == 0x5a4d and 2 of them
}

/*
  A staged payload has to carry the URI it will call and the loader it will use;
  both are visible before the traffic is.

  Tuning
  - Malleable profiles change the URIs and the loader name. Keep the loader
    markers and add the URIs you observe in your own sandbox runs.
  - This rule finds the implant after it lands. The T1071 Sigma rule finds the
    traffic; run both, and treat a file hit as a live incident.
*/
