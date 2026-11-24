rule hp_T1557_relay_tool_artefacts
{
    meta:
        description = "Name-resolution poisoning and credential-relay tool artefacts"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1557/"
        technique = "T1557"
        scope = "file"
        severity = "high"
    strings:
        $r1 = "Responder" ascii wide
        $r2 = "ntlmrelayx" ascii wide nocase
        $r3 = "SMBRelay" ascii wide nocase
        $r4 = "mitm6" ascii wide nocase
        $p1 = "LLMNR" ascii wide
        $p2 = "WPAD" ascii wide
    condition:
        1 of ($r1, $r2, $r3, $r4) and 1 of ($p1, $p2)
}

/*
  Interception tooling has to answer for a protocol it does not own, so it carries
  that protocol's name next to its own.

  Tuning
  - Legitimate network appliances also mention LLMNR and WPAD. Restrict the scan
    to endpoints, where neither has a reason to appear, and exclude the ones you
    run on purpose.
  - The durable controls are layer-2 authentication, SMB and LDAP signing, and
    disabling LLMNR and NBT-NS where you can.
*/
