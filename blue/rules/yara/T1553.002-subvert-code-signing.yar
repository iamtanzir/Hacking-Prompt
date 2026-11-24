rule hp_T1553_002_signature_theft_tooling
{
    meta:
        description = "Tool that copies or forges an Authenticode signature"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1553/002/"
        technique = "T1553.002"
        scope = "file"
        severity = "high"
    strings:
        $s1 = "sigthief" ascii wide nocase
        $s2 = "LimeLighter" ascii wide nocase
        $s3 = "sigcopy" ascii wide nocase
        $s4 = "AddSignatureToPe" ascii wide nocase
        $s5 = "SignTool" ascii wide
        $p1 = "WIN_CERTIFICATE" ascii wide
    condition:
        1 of ($s1, $s2, $s3, $s4) or ($s5 and $p1 and filesize < 5MB)
}

/*
  Signature theft needs code that reads one certificate table and writes another,
  plus the structure name it manipulates. The last clause catches general-purpose
  signing tooling on hosts that never build software.

  Tuning
  - Build servers and release pipelines match the SignTool clause; allowlist them
    by host, not by disabling the rule.
  - The control that matters is publisher-scoped code-integrity policy. With it,
    a stolen signature from an unlisted publisher still does not load.
*/
