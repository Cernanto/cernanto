# Observe a creative

Type: interface

Describe one authorized creative version in the twenty-five fields of the approved rubric, with time-coded evidence.

Every observation names the version and identity it was made from and gives each field one of its allowed values. A time is a whole number of milliseconds from the start, within the duration. `none` says that the asset was inspected and has no such moment, `unknown` that it could not be told.

- `asset_kind`: video, audio, still
- `duration_ms`: a whole number from 0, or unavailable
- `frame_width`, `frame_height`: a whole number from 1, or inapplicable
- `audio_track`: present, absent, unknown
- `opening`: performer, venue, title, offer, other, unknown
- `first_subject`: person, object, text, scenery, mixed, unknown
- `first_cut_ms`: a time, none, unknown
- `cut_count`: a whole number from 0, or unknown
- `cuts_per_minute`: a decimal from 0, or unavailable
- `visual_style`: stage, interview, animation, montage, mixed, unknown
- `tone`: playful, dramatic, reflective, factual, mixed, unknown
- `captions`: full, partial, absent, unknown
- `spoken_language`: a two-letter language code, multiple, none, unknown
- `voiceover`, `music`: yes, no, unknown
- `music_energy`: low, medium, high, inapplicable, unknown
- `speech_over_music`: yes, no, inapplicable, unknown
- `first_brand_ms`, `first_offer_ms`: a time, none, unknown
- `price_visible`, `show_date_visible`: yes, no, unknown
- `call_to_action`: book, learn, subscribe, other, none, unknown
- `first_cta_ms`: a time, none, unknown
- `end_card`: brand, offer, booking, mixed, none, unknown

The values agree with each other. The cut rate is the cut count per minute of duration, to two decimals. The first cut is none exactly when the count is 0. With an absent audio track voiceover and music are no and the spoken language is none. Music energy is inapplicable exactly when music is no, and speech over music when either voiceover or music is no. The first call to action is none exactly when the action is none.

A reference cites the moment a field was read from. The opening always has one, and so does each of voiceover, music, visible price and visible show date when it is yes.

An expired or unclaimed asset is refused.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
