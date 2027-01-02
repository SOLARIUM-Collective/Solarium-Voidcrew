The enclosed /sounds folder holds the sound files used for player selectable songs for an ingame jukebox. OGG and WAV are supported.

Using unnecessarily huge sounds can cause client side lag and should be avoided.

You may add as many sounds as you would like.

---

Naming Conventions:

Every sound you add must have a unique name. Avoid using the plus sign "+" and the period "." in names, as these are used internally to classify sounds.

Sound names must be in the format of [song name]+[length in deciseconds]+[beat in deciseconds].ogg

A three minute song title "SS13" that lasted 3 minutes would have a file name SS13+1800+5.ogg

Optional streaming for long Ogg Vorbis tracks

Put the original files in sounds/ as usual. From the repository root, run the
following commands with Python 3.9 or newer before starting the server. Replace
the example name with a file you are allowed to use. Pass all selected names
in one invocation.

    python tools/jukebox/prepare_pairs.py config/jukebox_music "Example+1800+5.ogg"
    python tools/jukebox/prepare_pairs.py config/jukebox_music --verify

The tool creates streams/ with two copies per track and a manifest. Only the
Ogg stream serials and page checksums change. Audio packets are preserved.
Allow twice the selected files' size in additional space. The second copy
allows a player to hear the same track on two machines independently.
Without a complete pair, or for a third simultaneous instance of that track,
the game uses the original file. The game never generates files at runtime.

Build in a fresh catalog when updating the selection. The tool refuses to
overwrite streams/. Verify the catalog before deployment. Replace the original
and its copies together while the server is stopped, then restart it. To stop
using streams, move streams/ out of the catalog before starting the server.

Optional local cache experiment

Streaming still requires a download on first use. To try preloading one known
track before joining the game, copy its verified a- and b- files into
tools/jukebox/pair/ as a.ogg and b.ogg. Compile tools/jukebox/preload.dme
separately in a fresh folder for each new pair. The files are embedded at
compile time. Host the result locally with Dream Daemon. Connect one Dream Seeker
on the same computer, wait for that world to close, then join the game using
the same client profile. The game itself does not start this helper.

This experiment transfers both copies up front, even if only one is used.
The helper can stall during transfer. Its fixed waits do not guarantee a cache
hit. A cache miss uses normal in-game delivery. Do not use it as a public lobby.
