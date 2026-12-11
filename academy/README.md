# CyberSid Academy narration

The free Fast Track course is narrated with Azure neural voices, recorded once and shipped with the course,
so every phone hears the same voice.

- `segments.json`: the narration script, made from the course text (free course only, nothing paid).
- `voice.py`: records it. Run the **Academy voice** workflow: `samples` makes short voice samples,
  `full` records the whole course with the chosen narrator voice.
- `audio/`: the recordings and `manifest.json` (when each line starts, and each word, for the karaoke highlight).

Needs the GitHub secrets `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` (an Azure Speech resource on the free F0 tier).
