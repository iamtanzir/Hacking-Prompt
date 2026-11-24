rule hp_T1003_credential_dumping
{
    meta:
        description = "Command and module strings from credential-dumping tooling"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1003/"
        technique = "T1003"
        scope = "file, memory"
        severity = "high"
    strings:
        $m1 = "sekurlsa::" ascii wide nocase
        $m2 = "lsadump::" ascii wide nocase
        $m3 = "privilege::debug" ascii wide nocase
        $m4 = "kerberos::golden" ascii wide nocase
        $m5 = "gentilkiwi" ascii nocase
        $m6 = "mimikatz" ascii wide nocase
    condition:
        uint16(0) == 0x5a4d and 2 of them
}

/*
  Scan endpoints and memory images, not mail gateways: these strings are the
  tool's own vocabulary, so a pair of them in a PE file is a strong signal and a
  single one is not.

  Tuning
  - Attackers recompile with different strings, so treat a miss as expected. The
    behavioural rules (T1003 Sigma, process_access into lsass) catch the rebuild.
  - Do not scan full disk images with wide strings on every host at every boot;
    schedule it and accept the cost.
*/
