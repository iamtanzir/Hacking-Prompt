rule hp_T1055_injection_api_cluster
{
    meta:
        description = "Small PE importing the classic remote-injection API set"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1055/"
        technique = "T1055"
        scope = "file, memory"
        severity = "medium"
    strings:
        $a1 = "VirtualAllocEx"
        $a2 = "WriteProcessMemory"
        $a3 = "CreateRemoteThread"
        $a4 = "NtCreateThreadEx"
        $a5 = "QueueUserAPC"
        $a6 = "RtlCreateUserThread"
    condition:
        uint16(0) == 0x5a4d and filesize < 10MB and 3 of them
}

/*
  These imports appear in debuggers, EDR agents and language runtimes too, so the
  rule is deliberately weak on its own: it narrows a hunt, it does not prove
  injection.

  Tuning
  - Sort hits by signature status; an unsigned binary with this import cluster
    and no version resource is worth opening.
  - For memory, the durable signal is a thread start address outside any mapped
    image, which needs a memory scanner rather than a file rule.
*/
