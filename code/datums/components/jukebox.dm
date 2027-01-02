// SOL EDIT - Removed the mute reason flags. Each update checks all mute conditions.
/**
 * ## Jukebox datum
 *
 * Plays music to nearby mobs when hosted in a movable or a turf.
 */
/datum/jukebox
	/// Atom that hosts the jukebox. Can be a turf or a movable.
	VAR_FINAL/atom/parent
	/// List of /datum/tracks we can play. Set via get_songs().
	VAR_FINAL/list/songs = list()
	/// Current song track selected
	VAR_FINAL/datum/track/selection
	/// Current song datum playing
	VAR_FINAL/sound/active_song_sound
	/// Whether the jukebox requires a connect_range component to check for new listeners
	VAR_PROTECTED/requires_range_check = TRUE

	/// Assoc list of all mobs listening to the jukebox to their sound status.
	VAR_PRIVATE/list/mob/listeners = list()
	// SOL EDIT START - Track channel ownership and stream selection for each listener.
	/// Stable route for each subscription. active_song_sound is shared and carries only the current send.
	VAR_PRIVATE/list/listener_channels = list()
	/// Pinned copy for each listener. Stopping another source must never change this selection.
	VAR_PRIVATE/list/listener_streams = list()
	/// Lazily constructed for this song. Keep the normal sound and its file untouched.
	VAR_PRIVATE/list/stream_sounds
	/// Channel number as text -> (listener -> jukebox). Different listeners can reuse a channel.
	VAR_PRIVATE/static/list/channel_users = list()
	// SOL EDIT END

	/// Volume of the songs played. Also serves as the max volume.
	/// Do not set directly, use set_new_volume() instead.
	VAR_PROTECTED/volume = 50

	/// Range at which the sound plays to players, can also be a view "XxY" string
	VAR_PROTECTED/sound_range
	/// How far away horizontally from the jukebox can you be before you stop hearing it
	VAR_PRIVATE/x_cutoff
	/// How far away vertically from the jukebox can you be before you stop hearing it
	VAR_PRIVATE/z_cutoff
	/// Whether the music loops when done.
	/// If FALSE, you must handle ending music yourself.
	var/sound_loops = FALSE

/datum/jukebox/New(atom/new_parent)
	if(!ismovable(new_parent) && !isturf(new_parent))
		stack_trace("[type] created on non-turf or non-movable: [new_parent ? "[new_parent] ([new_parent.type])" : "null"])")
		qdel(src)
		return

	parent = new_parent

	if(isnull(sound_range))
		sound_range = world.view
		var/list/worldviewsize = getviewsize(sound_range)
		x_cutoff = ceil(worldviewsize[1] * 1.25 / 2) // * 1.25 gives us some extra range to fade out with
		z_cutoff = ceil(worldviewsize[2] * 1.25 / 2) // and / 2 is because world view is the whole screen, and we want the centre

	if(requires_range_check)
		var/static/list/connections = list(COMSIG_ATOM_ENTERED = PROC_REF(check_new_listener))
		AddComponent(/datum/component/connect_range, parent, connections, max(x_cutoff, z_cutoff))

	songs = init_songs()
	if(length(songs))
		selection = songs[pick(songs)]

	RegisterSignal(parent, COMSIG_ENTER_AREA, PROC_REF(on_enter_area))
	RegisterSignal(parent, COMSIG_MOVABLE_MOVED, PROC_REF(on_moved))
	RegisterSignal(parent, COMSIG_QDELETING, PROC_REF(parent_delete))

/datum/jukebox/Destroy()
	unlisten_all()
	parent = null
	selection = null
	songs.Cut()
	active_song_sound = null
	return ..()

/// When our parent is deleted, we should go too.
/datum/jukebox/proc/parent_delete(datum/source)
	SIGNAL_HANDLER
	qdel(src)

/**
 * Initializes the track list.
 *
 * By default, this loads all tracks from the config datum.
 *
 * Returns
 * * An assoc list of track names to /datum/track. Track names must be unique.
 */
/datum/jukebox/proc/init_songs()
	return load_songs_from_config()

/// Loads the config sounds once, and returns a copy of them.
/datum/jukebox/proc/load_songs_from_config()
	var/static/list/config_songs
	if(isnull(config_songs))
		config_songs = list()
		var/list/tracks = flist("[global.config.directory]/jukebox_music/sounds/")
		for(var/track_file in tracks)
			var/datum/track/new_track = new()
			new_track.song_path = file("[global.config.directory]/jukebox_music/sounds/[track_file]")
			var/list/track_data = splittext(track_file, "+")
			if(length(track_data) < 3)
				continue
			new_track.song_name = track_data[1]
			new_track.song_length = text2num(track_data[2])
			new_track.song_beat = text2num(track_data[3])
			// SOL EDIT START - Use prepared streams only when both copies are present.
			// Optional prebuilt Ogg pair, outside the visible catalog. Never convert audio on play.
			if(endswith(lowertext(track_file), ".ogg"))
				var/stream_dir = "[global.config.directory]/jukebox_music/streams"
				var/first_path = "[stream_dir]/a-[track_file]"
				var/second_path = "[stream_dir]/b-[track_file]"
				if(fexists(first_path) && fexists(second_path))
					new_track.stream_files = list(file(first_path), file(second_path))
			// SOL EDIT END
			config_songs[new_track.song_name] = new_track

		if(!length(config_songs))
			var/datum/track/default/default_track = new()
			config_songs[default_track.song_name] = default_track

	// returns a copy so it can mutate if desired.
	return config_songs.Copy()

/**
 * Returns a set of general data relating to the jukebox for use in TGUI.
 *
 * Returns
 * * A list of UI data
 */
/datum/jukebox/proc/get_ui_data()
	var/list/data = list()
	var/list/songs_data = list()
	for(var/song_name in songs)
		var/datum/track/one_song = songs[song_name]
		UNTYPED_LIST_ADD(songs_data, list( \
			"name" = song_name, \
			"length" = DisplayTimeText(one_song.song_length), \
			"beat" = one_song.song_beat, \
		))

	data["active"] = !!active_song_sound
	data["songs"] = songs_data
	data["track_selected"] = selection?.song_name
	data["looping"] = sound_loops
	data["volume"] = volume
	return data

/**
 * Sets the sound's range to a new value. This can be a number or a view size string "XxY".
 * Then updates any mobs listening to it.
 */
/datum/jukebox/proc/set_sound_range(new_range)
	if(sound_range == new_range)
		return
	sound_range = new_range
	var/list/worldviewsize = getviewsize(sound_range)
	x_cutoff = ceil(worldviewsize[1] / 2)
	z_cutoff = ceil(worldviewsize[2] / 2)
	update_all()

/**
 * Sets the sound's volume to a new value.
 * Then updates any mobs listening to it.
 */
/datum/jukebox/proc/set_new_volume(new_vol)
	new_vol = clamp(new_vol, 0, initial(volume))
	if(volume == new_vol)
		return
	volume = new_vol
	if(!active_song_sound)
		return
	active_song_sound.volume = volume
	update_all()

/// Sets volume to the maximum possible value, the initial volume value.
/datum/jukebox/proc/set_volume_to_max()
	set_new_volume(initial(volume))

/**
 * Sets the sound's environment to a new value.
 * Then updates any mobs listening to it.
 */
/datum/jukebox/proc/set_new_environment(new_env)
	if(!active_song_sound || active_song_sound.environment == new_env)
		return
	active_song_sound.environment = new_env
	update_all()

/// Helper to stop the music for all mobs listening to the music.
/datum/jukebox/proc/unlisten_all()
	for(var/mob/listening as anything in listeners)
		deregister_listener(listening)
	// SOL EDIT - Discard the voices of the stopped track.
	stream_sounds = null
	active_song_sound = null

/// Helper to update all mobs currently listening to the music.
/datum/jukebox/proc/update_all()
	for(var/mob/listening as anything in listeners)
		update_listener(listening)

/// Helper to kickstart the music for all mobs in hearing range of the jukebox.
/datum/jukebox/proc/start_music()
	for(var/mob/nearby in hearers(sound_range, parent))
		register_listener(nearby)

/// Helper to get all mobs currently, ACTIVELY listening to the jukebox.
/datum/jukebox/proc/get_active_listeners()
	var/list/all_listeners = list()
	for(var/mob/listener as anything in listeners)
		if(listeners[listener] & SOUND_MUTE)
			continue
		all_listeners += listener
	return all_listeners

// SOL EDIT START - Give overlapping jukeboxes independent channels and streams.
/// Only simultaneous subscriptions on the same listener need different channels.
/datum/jukebox/proc/claim_listener_channel(mob/listener)
	PRIVATE_PROC(TRUE)
	if(listener_channels[listener])
		return listener_channels[listener]
	if(!length(channel_users))
		channel_users[num2text(CHANNEL_JUKEBOX)] = list()
	for(var/channel_key in channel_users)
		var/list/users = channel_users[channel_key]
		if(users[listener])
			continue
		users[listener] = src
		listener_channels[listener] = text2num(channel_key)
		return listener_channels[listener]

	var/channel = SSsounds.reserve_sound_channel_datumless()
	if(!channel)
		return FALSE
	var/list/new_users = list()
	new_users[listener] = src
	channel_users[num2text(channel)] = new_users
	listener_channels[listener] = channel
	return channel

/// Release a shared reservation only after its last listener has gone.
/datum/jukebox/proc/release_listener_channel(mob/listener)
	PRIVATE_PROC(TRUE)
	var/channel = listener_channels[listener]
	if(!channel)
		return
	listener_channels -= listener
	var/channel_key = num2text(channel)
	var/list/users = channel_users[channel_key]
	users -= listener
	if(channel != CHANNEL_JUKEBOX && !length(users))
		channel_users -= channel_key
		SSsounds.free_sound_channel(channel)

/// A client can play only one instance of each streamed resource in a given sound mode.
/// Keep the ordinary file free for other consumers, unpaired tracks and further overlaps.
/datum/jukebox/proc/claim_listener_stream(mob/listener)
	PRIVATE_PROC(TRUE)
	if(!selection?.stream_files || !istype(parent, /obj/machinery/jukebox))
		return
	var/list/available = list(1, 2)
	for(var/channel_key in channel_users)
		var/list/users = channel_users[channel_key]
		var/datum/jukebox/other = users[listener]
		if(!other || other == src || other.selection != selection)
			continue
		available -= other.listener_streams[listener]
	if(length(available))
		listener_streams[listener] = available[1]

/// A paired machine needs the normal file only if a listener cannot use a stream.
/// Keep a settings template for late listeners and starts in an empty room.
/datum/jukebox/proc/initial_song_sound()
	if(selection.stream_files && istype(parent, /obj/machinery/jukebox))
		return sound()
	return sound(selection.song_path)
// SOL EDIT END

/// Registers the passed mob as a new listener to the jukebox.
/datum/jukebox/proc/register_listener(mob/new_listener)
	PROTECTED_PROC(TRUE)

	// SOL EDIT START - Subscribe once and release the channel on logout or deletion.
	if(new_listener in listeners)
		return
	listeners[new_listener] = NONE
	RegisterSignals(new_listener, list(COMSIG_QDELETING, COMSIG_MOB_LOGOUT), PROC_REF(listener_gone))
	// SOL EDIT END

	if(isnull(new_listener.client))
		RegisterSignal(new_listener, COMSIG_MOB_LOGIN, PROC_REF(listener_login))
		return

	// SOL EDIT START - Reserve a channel before sending audio to this listener.
	if(!claim_listener_channel(new_listener))
		// Running out of channels must not interrupt an existing subscription.
		deregister_listener(new_listener)
		return
	claim_listener_stream(new_listener)
	RegisterSignals(new_listener, list(COMSIG_MOVABLE_MOVED, COMSIG_MOB_JUKEBOX_PREFERENCE_APPLIED, SIGNAL_ADDTRAIT(TRAIT_DEAF), SIGNAL_REMOVETRAIT(TRAIT_DEAF)), PROC_REF(listener_changed))
	// SOL EDIT END

	if(isnull(active_song_sound))
		var/area/juke_area = get_area(parent)
		// SOL EDIT - Defer opening the original file until a listener needs it.
		active_song_sound = initial_song_sound()
		active_song_sound.priority = 255
		active_song_sound.falloff = 2
		// SOL EDIT - Volume is now set per listener when sending the sound.
		active_song_sound.y = 1
		active_song_sound.environment = juke_area.sound_environment || SOUND_ENVIRONMENT_NONE
		active_song_sound.repeat = sound_loops

	update_listener(new_listener)
	// if you have a sound with status SOUND_UPDATE,
	// and try to play it to a client who is not listening to the sound already,
	// it will not work.
	// so we only add this status AFTER the first update, which plays the first sound.
	// and after that it's fine to keep it on the sound so it updates as the x/z does.
	listeners[new_listener] |= SOUND_UPDATE

// SOL EDIT START - Handle logout and refresh the sound on hearing or position changes.
/// Drop the old subscription before the mob can be controlled by a different client.
/datum/jukebox/proc/listener_gone(mob/source)
	SIGNAL_HANDLER
	deregister_listener(source)

/// Position, volume preference and hearing changes all need a fresh mask.
/datum/jukebox/proc/listener_changed(mob/source)
	SIGNAL_HANDLER
	update_listener(source)
// SOL EDIT END

/// Allows mobs who are clientless when the music starts to hear it when they log in.
/datum/jukebox/proc/listener_login(mob/source)
	SIGNAL_HANDLER
	deregister_listener(source)
	register_listener(source)

// SOL EDIT - The shared listener update replaces the separate deafness and unmute handlers.
/// Deregisters the passed mob as a listener to the jukebox, stopping the music.
/datum/jukebox/proc/deregister_listener(mob/no_longer_listening)
	PROTECTED_PROC(TRUE)

	// SOL EDIT START - Stop only the channel owned by this subscription and release it.
	if(!(no_longer_listening in listeners))
		return
	var/channel = listener_channels[no_longer_listening]
	if(channel && (listeners[no_longer_listening] & SOUND_UPDATE))
		no_longer_listening.stop_sound_channel(channel)
	release_listener_channel(no_longer_listening)
	listener_streams -= no_longer_listening
	listeners -= no_longer_listening
	UnregisterSignal(no_longer_listening, list(
		COMSIG_MOB_LOGIN,
		COMSIG_MOB_LOGOUT,
	// SOL EDIT END
		COMSIG_QDELETING,
		COMSIG_MOVABLE_MOVED,
		COMSIG_MOB_JUKEBOX_PREFERENCE_APPLIED,
		SIGNAL_ADDTRAIT(TRAIT_DEAF),
		SIGNAL_REMOVETRAIT(TRAIT_DEAF),
	))

/// Updates the passed mob's sound in according to their position and status.
/datum/jukebox/proc/update_listener(mob/listener)
	PROTECTED_PROC(TRUE)

	// SOL EDIT START - Skip listeners without an active channel or client.
	var/channel = listener_channels[listener]
	if(!active_song_sound || !channel || !listener.client)
		return
	// SOL EDIT END

	var/turf/sound_turf = get_turf(parent)
	var/turf/listener_turf = get_turf(listener)
	// SOL EDIT START - Apply current position, volume and mute state to the selected voice.
	var/same_level = sound_turf && listener_turf && sound_turf.z == listener_turf.z
	var/new_x = same_level ? sound_turf.x - listener_turf.x : 0
	var/new_z = same_level ? sound_turf.y - listener_turf.y : 0
	var/pref_volume = listener.client.prefs.read_preference(/datum/preference/numeric/volume/sound_jukebox)
	var/muted = !same_level || abs(new_x) > x_cutoff || abs(new_z) > z_cutoff || !pref_volume || HAS_TRAIT(listener, TRAIT_DEAF)

	// Recompute all reasons before sending. Keep SOUND_UPDATE off for the initial play.
	listeners[listener] = (listeners[listener] & SOUND_UPDATE) | (muted ? SOUND_MUTE : NONE)
	var/stream_slot = listener_streams[listener]
	var/sound/voice = active_song_sound
	if(stream_slot)
		if(!stream_sounds)
			stream_sounds = list(null, null)
		voice = stream_sounds[stream_slot]
		if(!voice)
			voice = sound(selection.stream_resource(stream_slot))
			stream_sounds[stream_slot] = voice
			voice.priority = active_song_sound.priority
			voice.falloff = active_song_sound.falloff
			voice.y = active_song_sound.y
			voice.repeat = active_song_sound.repeat
		voice.environment = active_song_sound.environment

	else if(isnull(voice.file))
		// Build a real sound for the ordinary route. Never send the empty template.
		voice = sound(selection.song_path)
		voice.priority = active_song_sound.priority
		voice.falloff = active_song_sound.falloff
		voice.y = active_song_sound.y
		voice.repeat = active_song_sound.repeat
		voice.environment = active_song_sound.environment
		active_song_sound = voice

	voice.channel = channel
	voice.x = new_x
	voice.z = new_z
	voice.volume = volume * (pref_volume / 100)
	voice.status = listeners[listener]
	if(stream_slot && !(voice.status & SOUND_UPDATE))
		voice.status |= SOUND_STREAM
	SEND_SOUND(listener, voice)
	// SOL EDIT END

/// When the jukebox moves, we need to update all listeners.
/datum/jukebox/proc/on_moved(datum/source, ...)
	SIGNAL_HANDLER
	update_all()

/// When the jukebox enters a new area entirely, we need to update the environment to the new area's.
/datum/jukebox/proc/on_enter_area(datum/source, area/area_to_register)
	SIGNAL_HANDLER
	set_new_environment(area_to_register.sound_environment || SOUND_ENVIRONMENT_NONE)

/// Check for new mobs entering the jukebox's range.
/datum/jukebox/proc/check_new_listener(datum/source, atom/movable/entered)
	SIGNAL_HANDLER

	if(isnull(active_song_sound))
		return
	if(!ismob(entered))
		return
	if(entered in listeners)
		return
	register_listener(entered)

/**
 * Subtype which only plays the music to the mob you pass in via start_music().
 *
 * Multiple mobs can still listen at once, but you must register them all manually via start_music().
 */
/datum/jukebox/single_mob
	requires_range_check = FALSE

/datum/jukebox/single_mob/start_music(mob/solo_listener)
	register_listener(solo_listener)

// SOL EDIT - Removed the matching undef directives for the old mute flags.
/// Track datums, used in jukeboxes
/datum/track
	/// Readable name, used in the jukebox menu
	var/song_name = "generic"
	/// Filepath of the song
	var/song_path = null
	// SOL EDIT START - Keep stream files separate from the original track.
	/// Two distinct Vorbis containers of the same audio, shared via the config catalog.
	var/list/stream_files
	/// Only the two requested resources can be pinned for this catalog entry.
	VAR_PRIVATE/list/stream_resources
	// SOL EDIT END
	/// How long is the song in deciseconds
	var/song_length = 0
	/// How long is a beat of the song in decisconds
	/// Used to determine time between effects when played
	var/song_beat = 0

// SOL EDIT START - Reuse each stream resource after its first request.
/// Share the immutable RSC handle, never a mutable sound object. Retry on copy failure.
/datum/track/proc/stream_resource(slot)
	if(!stream_resources)
		stream_resources = list(null, null)
	if(!stream_resources[slot])
		stream_resources[slot] = fcopy_rsc(stream_files[slot])
	return stream_resources[slot] ? stream_resources[slot] : stream_files[slot]
// SOL EDIT END

// Default track supplied for testing and also because it's a banger
/datum/track/default
	song_path = 'sound/music/lobby_music/title3.ogg'
	song_name = "Tintin on the Moon"
	song_length = 3 MINUTES + 52 SECONDS
	song_beat = 1 SECONDS
