# IR Hub remote layout, version 1

You are turning a photo of an infrared remote control into a **remote layout**: one JSON object that describes what
the remote looks like. The IR Hub draws the remote from it, and each button on the drawing sends the infrared code
that the user teaches it later. You describe the buttons' shape, position, symbol and function. You never supply IR
codes.

This file is complete on its own. Two companion files hold the same rules in machine-readable form:
`remote-layout.schema.json` (JSON Schema) and `remote-layout.registry.json` (the icon names and function ids listed
at the end of this file).

## What to reply with

* The JSON object only: no explanation before or after it, no comments inside it.
* Put anything you are unsure of in `"notes"` (short sentences), not in your reply text.
* Describe only buttons you can see. Do not add buttons the remote does not have, and do not leave out buttons it
  does have.
* If a layout you sent is rejected, the user pastes back a list of problems. Reply with the whole corrected JSON
  object, not just the changed parts.

## Reading the photo

1. Find the remote's body (its outline). Imagine it straightened and upright, with the end that has the power button
   at the top.
2. Scale it so that the body is exactly **400 units wide**. The height follows from the photo's proportions: a
   remote 4.5 times as tall as it is wide is 1800 units tall. Height must be 200 to 2400.
3. Coordinates start at the body's top-left corner: `x` grows to the right (0 to 400), `y` grows downwards
   (0 to the height). Every number is a **whole number**.
4. Each button's `x` and `y` are its **centre**. `w` and `h` are its full width and height.
5. Buttons must stay inside the body and must not overlap each other. Touching is fine, and the hub allows 3 units of
   slack for measuring error. If two buttons seem to overlap, make them smaller rather than moving them.
6. Measure carefully. A good layout matches the photo's proportions closely enough that the user recognises every
   button at a glance.

## The top level

```json
{
  "format": "irhub-remote",
  "version": 1,
  "name": "Fire TV",
  "brand": "Amazon",
  "category": "media",
  "size": [400, 1510],
  "theme": "dark",
  "body": {"radius": 75, "fill": "#242424"},
  "controls": [ … ],
  "labels": [ … ],
  "frames": [ … ],
  "notes": [ … ]
}
```

| Field | Required | Rules |
|---|---|---|
| `format` | yes | Always `"irhub-remote"`. |
| `version` | yes | Always `1`. |
| `name` | yes | What the user would call the remote, at most 48 characters. |
| `brand`, `model` | no | Only if printed on the remote or certain. At most 48 characters each. |
| `category` | yes | One of the categories below. |
| `size` | yes | `[400, height]`, height 200 to 2400. |
| `theme` | no | `"dark"` for a dark body, `"light"` for a light one (the default). |
| `body` | yes | `{"radius": 0–200, "fill": "#RRGGBB"}`: the corner radius of the outline, and its colour. A remote with fully rounded ends has a radius of about 100 to 200. |
| `controls` | yes | The buttons, as a list of controls (next section). At least one. |
| `labels` | no | Printed text that is not a button: logos, section titles. At most 64. |
| `frames` | no | Printed outlines around groups of buttons. At most 16. |
| `notes` | no | Up to 16 short sentences (300 characters each) about anything uncertain. |

No other fields are allowed anywhere: an unknown field is an error.

Categories: `tv`, `projector`, `audio` (audio and AV receivers), `media` (streaming sticks and media players),
`settop` (set-top and cable boxes), `ac` (air conditioners), `fan` (fans and air purifiers), `heater` (heaters and
fireplaces), `light`, `camera`, `other`.

Colours are always `"#RRGGBB"`.

## Keys

A key is one pressable button. Every control below is made of keys, and each key has these fields:

| Field | Required | Rules |
|---|---|---|
| `id` | yes | What the key does: a **function id** from the table at the end. Lowercase letters, digits and `_`, starting with a letter, at most 32 characters, unique in the layout. |
| `icon` | no | A symbol printed on the key: an **icon name** from the table at the end. |
| `text` | no | Text printed on the key, as printed (`"NETFLIX"`, `"HDMI 1"`), at most 24 characters. Use `\n` for a second line. |
| `fill` | no | The key's colour, when it differs from the body (`"#D32F2F"` for a red key). |
| `ink` | no | The colour of the key's symbol or text, when it is not plain white or black. |
| `font` | no | Text size, 6 to 60, only if the default looks wrong. |

Choosing the `id`:

* Use the function id from the table whenever one fits: `vol_up`, not `volume_up`; `num_1`, not `digit_1`. The
  table's "also called" names are rejected.
* For a key with no matching function id, make a short descriptive id from what is printed on it: `netflix`,
  `prime_video`, `hdmi_1`, `sleep_30`, `pic_off`.
* If you cannot tell what a key does, use `unknown_1`, `unknown_2`… and say so in `notes`. The user will check it.

Choosing what is drawn on the key: if the key shows a symbol that matches an icon, use `icon`; if it shows words or
digits, use `text`; if it shows both, use both. A key with neither is drawn blank, which is only right for keys that
really are blank (a coloured key has its `fill`).

## Controls

`controls` is a list. Each entry is one of the seven control types. A plain key has no `type`; every other control
has one.

### Plain key

```json
{"id": "power", "icon": "power", "x": 80, "y": 87, "w": 65, "h": 65, "shape": "circle"}
```

Fields: the key fields, plus `x`, `y`, `w`, `h` (4 to 400 wide, 4 to 2400 tall), `shape` and `radius`.

`shape` is one of `circle`, `ellipse`, `rect`, `rounded` (the default: a rectangle with rounded corners), `pill`
(fully rounded ends). `radius` (0 to 200) sets the corner radius of a `rounded` key.

### Grid: evenly spaced keys of one size

```json
{"type": "grid", "x": 80, "y": 666, "dx": 120, "dy": 120, "w": 88, "h": 88, "columns": 3, "shape": "circle",
 "keys": [{"id": "back", "icon": "back"}, {"id": "home", "icon": "home"}, {"id": "menu", "icon": "list"},
          {"id": "rewind", "icon": "rewind"}, {"id": "play_pause", "icon": "play_pause"}, {"id": "ffwd", "icon": "ffwd"}]}
```

`x`, `y` is the centre of the **first** key (top left). Keys fill rows from left to right: key *i* is centred at
`x + (i mod columns) × dx`, `y + floor(i / columns) × dy`. `dx` and `dy` are the distances between neighbouring
centres. `columns` is 1 to 12, `keys` holds 1 to 64 keys, and `w`, `h`, `shape` and `radius` apply to every key. A
number pad is a grid. Use grids wherever buttons line up evenly: they keep the layout small.

A control-level `fill`, `ink` or `font` applies to all its keys; a key's own value wins.

### Strip: one bar split into side-by-side keys

```json
{"type": "strip", "x": 200, "y": 900, "w": 300, "h": 60,
 "keys": [{"id": "red", "fill": "#D32F2F"}, {"id": "green", "fill": "#388E3C"}, {"id": "yellow", "fill": "#FBC02D"}, {"id": "blue", "fill": "#1976D2"}]}
```

`x`, `y`, `w`, `h` describe the whole bar; it is split into 1 to 8 equal keys, left to right, with rounded outer ends.

### Rocker: one tall key that is pressed at the top or the bottom

```json
{"type": "rocker", "x": 200, "y": 963, "w": 88, "h": 202,
 "top": {"id": "vol_up", "icon": "plus"}, "bottom": {"id": "vol_down", "icon": "minus"}}
```

`x`, `y`, `w`, `h` describe the whole rocker. Both `top` and `bottom` are required.

### D-pad: a ring of four arrow keys around a centre key

```json
{"type": "dpad", "x": 200, "y": 425, "outer": 326, "inner": 198, "fill": "#171717",
 "up": {"id": "up"}, "right": {"id": "right"}, "down": {"id": "down"}, "left": {"id": "left"}, "center": {"id": "ok"}}
```

`x`, `y` is the centre. `outer` is the ring's outside diameter (40 to 400), `inner` the diameter of the hole in the
middle (16 or more, and more than 20 less than `outer`). The slots are `up`, `right`, `down`, `left` and `center`; give
the ones the remote has. Arrow keys get small chevrons automatically, so they need no icon.

### Wheel: a ring with no visible split

Like a d-pad, with the same fields, for a ring whose four sides are pressed but which looks like one smooth ring
(common on TV remotes). Use `dpad` when the four arrows are separate pieces.

### Diamond: a square block split diagonally, with optional corner keys

```json
{"type": "diamond", "x": 200, "y": 700, "w": 300, "h": 260, "center_w": 90, "center_h": 70,
 "up": {"id": "up"}, "right": {"id": "right"}, "down": {"id": "down"}, "left": {"id": "left"}, "center": {"id": "ok"},
 "top_left": {"id": "home", "text": "HOME"}, "top_right": {"id": "options", "text": "OPTIONS"},
 "bottom_left": {"id": "back", "icon": "back"}, "bottom_right": {"id": "menu", "text": "MENU"}}
```

A rectangle `w` × `h` centred at `x`, `y`, cut into four arrow triangles that meet at the centre key, with up to four
corner triangles. `center_w` and `center_h` (8 or more) size the centre key and must be less than half of `w` and `h`.
Slots: `up`, `right`, `down`, `left`, `center`, `top_left`, `top_right`, `bottom_right`, `bottom_left`. Typical of AV
receiver remotes.

## Labels and frames

```json
"labels": [{"x": 200, "y": 1440, "text": "fire tv", "size": 28, "color": "#9A9A9A"}],
"frames": [{"x": 200, "y": 560, "w": 340, "h": 220, "radius": 12, "color": "#555555"}]
```

A label is printed text that is not a button: `x`, `y` is the centre of the text, `text` is at most 40 characters on
one line, `size` 6 to 80 (default 16), `color` optional. A frame is a printed outline around a group of buttons:
`x`, `y`, `w`, `h` as for keys, `radius` 0 to 200 (default 6), `color` optional. Neither is pressable, and both may
overlap buttons. Skip decorations you cannot read: they are optional.

## Limits

* The JSON is at most 12 KB (12,288 bytes). Write it compactly: one control per line is fine; avoid indenting every
  field.
* At most 128 keys, 64 labels, 16 frames and 16 notes.
* All numbers are whole numbers.

## Check before you reply

1. `format`, `version`, `name`, `category`, `size`, `body` and `controls` are present; `size` is `[400, height]`.
2. Every key's centre and outline lie inside 0 to 400 across and 0 to the height down.
3. No two keys overlap (look especially at grids: `dx` must be at least `w`, and `dy` at least `h`, unless keys
   really touch).
4. Every `id` is unique, uses a function id from the table where one fits, and never an "also called" name.
5. Every `icon` is a name from the icon table.
6. The number of keys matches the number of buttons on the photo.
7. The lowest buttons are near the bottom of the body. If they are far above it, the height is probably wrong.
8. Uncertain things are in `notes`.

## A complete example

```json
{
 "format": "irhub-remote", "version": 1, "name": "Fire TV", "category": "media", "size": [400, 1510], "theme": "dark",
 "body": {"radius": 75, "fill": "#242424"},
 "controls": [
  {"id": "power", "icon": "power", "x": 80, "y": 87, "w": 65, "h": 65, "shape": "circle"},
  {"id": "voice", "icon": "mic", "x": 200, "y": 181, "w": 88, "h": 88, "shape": "circle"},
  {"type": "dpad", "x": 200, "y": 425, "outer": 326, "inner": 198, "fill": "#171717",
   "up": {"id": "up"}, "right": {"id": "right"}, "down": {"id": "down"}, "left": {"id": "left"}, "center": {"id": "ok"}},
  {"type": "grid", "x": 80, "y": 666, "dx": 120, "dy": 120, "w": 88, "h": 88, "columns": 3, "shape": "circle",
   "keys": [{"id": "back", "icon": "back"}, {"id": "home", "icon": "home"}, {"id": "menu", "icon": "list"},
            {"id": "rewind", "icon": "rewind"}, {"id": "play_pause", "icon": "play_pause"}, {"id": "ffwd", "icon": "ffwd"}]},
  {"type": "rocker", "x": 200, "y": 963, "w": 88, "h": 202, "top": {"id": "vol_up", "icon": "plus"}, "bottom": {"id": "vol_down", "icon": "minus"}},
  {"id": "mute", "icon": "mute", "x": 200, "y": 1138, "w": 88, "h": 88, "shape": "circle"}
 ],
 "labels": [{"x": 200, "y": 1440, "text": "fire tv", "size": 28, "color": "#9A9A9A"}],
 "notes": ["The navigation ring is unmarked. Voice may use Bluetooth rather than IR."]
}
```

## Function ids

Use these ids for keys that do these things. Names under "also called" are rejected: use the id instead.

<!-- functions:start -->
| Function id | What it does | Also called (rejected) |
|---|---|---|
| `power` | Power | `power_toggle` |
| `power_on` | On |  |
| `power_off` | Off |  |
| `vol_up` | Volume up | `volume_up`, `vol_plus` |
| `vol_down` | Volume down | `volume_down`, `vol_minus` |
| `mute` | Mute |  |
| `ch_up` | Channel up | `channel_up` |
| `ch_down` | Channel down | `channel_down` |
| `input` | Input | `source` |
| `home` | Home |  |
| `menu` | Menu |  |
| `back` | Back |  |
| `exit` | Exit |  |
| `info` | Info | `information` |
| `guide` | Guide | `epg` |
| `up` | Up | `nav_up` |
| `down` | Down | `nav_down` |
| `left` | Left | `nav_left` |
| `right` | Right | `nav_right` |
| `ok` | OK | `enter`, `select` |
| `play_pause` | Play/pause | `playpause` |
| `play` | Play |  |
| `pause` | Pause |  |
| `stop` | Stop |  |
| `prev` | Previous | `previous`, `skip_back` |
| `next` | Next | `skip_forward` |
| `rewind` | Rewind | `rew` |
| `ffwd` | Fast forward | `fast_forward` |
| `record` | Record |  |
| `eject` | Eject |  |
| `cool_hi` | Cool (high) |  |
| `cool_lo` | Cool (low) |  |
| `cool` | Cool |  |
| `heat_hi` | Heat (high) |  |
| `heat_lo` | Heat (low) |  |
| `heat` | Heat |  |
| `dry` | Dry |  |
| `fan_only` | Fan only |  |
| `auto` | Auto |  |
| `temp_up` | Warmer | `temperature_up` |
| `temp_down` | Cooler | `temperature_down` |
| `mode` | Mode |  |
| `speed_up` | Faster |  |
| `speed_down` | Slower |  |
| `speed` | Speed | `fan_mode`, `fan_speed` |
| `swing` | Swing |  |
| `timer` | Timer |  |
| `sleep` | Sleep |  |
| `brightness_up` | Brighter |  |
| `brightness_down` | Dimmer |  |
| `white` | White |  |
| `red` | Red |  |
| `green` | Green |  |
| `blue` | Blue |  |
| `yellow` | Yellow |  |
| `num_0` | 0 | `digit_0`, `number_0` |
| `num_1` | 1 | `digit_1`, `number_1` |
| `num_2` | 2 | `digit_2`, `number_2` |
| `num_3` | 3 | `digit_3`, `number_3` |
| `num_4` | 4 | `digit_4`, `number_4` |
| `num_5` | 5 | `digit_5`, `number_5` |
| `num_6` | 6 | `digit_6`, `number_6` |
| `num_7` | 7 | `digit_7`, `number_7` |
| `num_8` | 8 | `digit_8`, `number_8` |
| `num_9` | 9 | `digit_9`, `number_9` |
| `settings` | Settings |  |
| `voice` | Voice |  |
| `subtitles` | Subtitles |  |
| `audio` | Audio track |  |
| `options` | Options |  |
| `display` | Display |  |
| `list` | List |  |
| `apps` | Apps |  |
| `favorite` | Favourite |  |
| `tools` | Tools |  |
| `speed_low` | Low speed | `fan_low` |
| `speed_high` | High speed | `fan_high` |
| `aspect` | Aspect ratio |  |
| `picture` | Picture mode |  |
| `sound` | Sound mode |  |
| `text` | Teletext |  |
| `bluetooth` | Bluetooth |  |
| `repeat` | Repeat |  |
| `shuffle` | Shuffle |  |
| `random` | Random |  |
| `top_menu` | Top menu |  |
| `popup_menu` | Pop-up menu |  |
| `light_on` | Light on |  |
| `light_off` | Light off |  |
<!-- functions:end -->

## Icons

Use these names for `icon`. Pick the one whose description matches the symbol printed on the key; if none does,
use `text` instead.

<!-- icons:start -->
| Icon | The symbol it stands for |
|---|---|
| `power` | power symbol: a circle broken at the top, with a short vertical bar |
| `plus` | plus sign |
| `minus` | minus sign |
| `up` | chevron pointing up |
| `down` | chevron pointing down |
| `left` | chevron pointing left |
| `right` | chevron pointing right |
| `ok` | ring with a dot in the middle (OK / select) |
| `home` | house |
| `back` | curved arrow turning back to the left |
| `settings` | two sliders (settings / gear key) |
| `mute` | speaker with a cross |
| `volume` | speaker with sound waves |
| `play` | triangle pointing right |
| `pause` | two vertical bars |
| `play_pause` | triangle and two bars |
| `stop` | filled square |
| `prev` | bar and triangle pointing left (skip back) |
| `next` | triangle pointing right and bar (skip forward) |
| `rewind` | two triangles pointing left |
| `ffwd` | two triangles pointing right |
| `record` | filled dot |
| `eject` | triangle over a bar |
| `mic` | microphone (voice key) |
| `input` | box with an arrow going in (source / input) |
| `list` | bulleted list |
| `more` | three dots in a row |
| `menu` | three horizontal lines |
| `info` | letter i in a circle |
| `guide` | grid of four squares (guide / apps) |
| `exit` | cross (X) |
| `subtitles` | box with text lines (subtitles / CC) |
| `snow` | snowflake (cool) |
| `sun` | sun (heat / brightness) |
| `drop` | water drop (dry) |
| `fan` | fan blades |
| `clock` | clock face (timer) |
| `moon` | crescent moon (sleep) |
| `bluetooth` | Bluetooth rune |
| `tv` | TV screen on a stand |
| `light` | light bulb |
| `star` | star (favourite) |
<!-- icons:end -->
