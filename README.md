<p align=center><img src="icon.png" width=160 alt=""></p>

# ac1-nx-installer: Assassin's Creed

The web installer for [ac1-nx](https://github.com/iqbalriz/ac1-nx) (Assassin's Creed on the Nintendo Switch, from the
ultimate base), made from
[renut_nx_ultimate_installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer).

**https://iqbalriz.github.io/ac1-nx-installer/**

The player gives the page their Xbox 360 disc of the game (an `.iso` or the extracted folder). In the browser, with
nothing uploaded, the page writes `switch/ac1-nx/` with:

- **17,319 shaders**: 92 in `default.xex` and 17,227 in the game's `.forge` archives (one record coding this fork adds,
  `forge`: the archive's LZX runs decoded by `lib/forge.js`; the port's `tools/ac1_shader_records.py` writes the records).
- **The shader variants compiled for the Switch** from the pipeline list in `release/` (the console prebuilds those
  pipelines).
- **The game's files as they are**: the `.forge` archives are already compressed (LZX), and so is their sound (XMA). The
  game has no PCM sound, so there is no Opus step.
- **The movies as H.265** (an option, on by default): the 4 Bink movies with pictures (317 MB) re-encoded to about a
  quarter, ZXC-packed, which the Switch's video hardware plays through the port's Bink hook (pgr4-nx's, from blur-nx).
  Needs the browser's H.265 encoder; without it the original movies are kept and the game decodes them on the CPU, as on
  the Xbox 360.

What this fork changed from the template: `game.json`; `lib/forge.js` and the `forge` record coding in `lib/sources.js`
(checked by `test/forge_node.mjs` and `test/records_node.mjs`); the Bink movies' re-encode from spongebob-nx-installer
(pgr4-nx-installer's and blur-nx-installer's); `py/` from the port (`tools/sync_from_base.py`), `wasm/renut_hlsl` and
`wasm/uam` rebuilt from it.

Making a release, testing locally and how the page works: see
[renut_nx_ultimate_installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer)'s README.

## License

GPL-3.0 ([LICENSE](LICENSE)); the libraries and tools it carries are listed in [NOTICES.md](NOTICES.md). Assassin's Creed
is a trademark of Ubisoft Entertainment. Not affiliated with or endorsed by Ubisoft, Microsoft or Nintendo. You must
provide your own legally obtained copy of the game.
