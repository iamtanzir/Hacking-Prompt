rule hp_T1594_fuzzing_tool_artefacts
{
    meta:
        description = "Directory fuzzing tool binaries and wordlist paths"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1594/"
        technique = "T1594"
        scope = "file"
        severity = "low"
    strings:
        $f1 = "gobuster" ascii wide nocase
        $f2 = "feroxbuster" ascii wide nocase
        $f3 = "ffuf" ascii wide
        $f4 = "wfuzz" ascii wide nocase
        $w1 = "/usr/share/wordlists" ascii
        $w2 = "directory-list-2.3" ascii
    condition:
        2 of ($f*) or (1 of ($f*) and 1 of ($w*))
}

/*
  A fuzzer on disk is one step away from a fuzzer against your site.

  Tuning
  - Web teams run these on purpose. Keep the rule on production and DMZ hosts,
    where a fuzzer binary has no role.
  - The server-side signal (T1594 Sigma, 404 bursts) tells you it ran; this tells
    you where it came from.
*/
