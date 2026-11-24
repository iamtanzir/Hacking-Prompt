rule hp_T1110_cracking_artefacts
{
    meta:
        description = "Cracking tool state files and wordlist markers left on disk"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1110/"
        technique = "T1110"
        scope = "file"
        severity = "medium"
    strings:
        $h1 = "hashcat.potfile" ascii
        $h2 = "HashcatRestore" ascii
        $h3 = "hashcat --" ascii
        $w1 = "rockyou" ascii nocase
        $w2 = "/usr/share/wordlists" ascii
        $x1 = "$HEX[" ascii
    condition:
        2 of them or $x1 and 1 of ($h*)
}

/*
  A cracking run leaves a potfile, a restore point or a wordlist path. Those files
  are also the evidence that a password set is being attacked, which matters more
  than the tool name.

  Tuning
  - Password audit teams produce exactly these files. Keep the scan on endpoints
    and servers, and treat a hit on a workstation as a conversation first.
  - The control is password policy and MFA, not this rule: hash rate only decides
    how long the guess takes.
*/
