#define PING_BUFFER_TIME 25

SUBSYSTEM_DEF(server_maint)
	name = "Server Tasks"
	wait = 6
	flags = SS_POST_FIRE_TIMING
	priority = FIRE_PRIORITY_SERVER_MAINT
	init_stage = INITSTAGE_EARLY
	runlevels = RUNLEVEL_LOBBY | RUNLEVELS_DEFAULT
	var/list/currentrun
	// VOIDCREW EDIT ADDITION START
	/// Next slot in the snapshot, independent of joins and disconnects.
	var/currentrun_index
	/// Avoid repeating side effects if the snapshot contains a duplicate.
	var/list/visited_clients
	// VOIDCREW EDIT ADDITION END
	///Associated list of list names to lists to clear of nulls
	var/list/lists_to_clear
	///Delay between list clearings in ticks
	var/delay = 5
	var/cleanup_ticker = 0

/datum/controller/subsystem/server_maint/Initialize()
	if (fexists("tmp/"))
		fdel("tmp/")

	if (CONFIG_GET(flag/hub) && !world.update_hub_visibility(TRUE))
		log_config("BYOND Hub listing is disabled because HUB_PASSWORD is missing.")
	//Keep in mind, because of how delay works adding a list here makes each list take wait * delay more time to clear
	//Do it for stuff that's properly important, and shouldn't have null checks inside its other uses
	lists_to_clear = list(
		"player_list" = GLOB.player_list,
		"mob_list" = GLOB.mob_list,
		"alive_mob_list" = GLOB.alive_mob_list,
		"suicided_mob_list" = GLOB.suicided_mob_list,
		"dead_mob_list" = GLOB.dead_mob_list,
		"keyloop_list" = GLOB.keyloop_list, //A null here will cause new clients to be unable to move. totally unacceptable
	)

	var/datum/tgs_version/tgsversion = world.TgsVersion()
	if(tgsversion)
		SSblackbox.record_feedback("text", "server_tools", 1, tgsversion.raw_parameter)

	return SS_INIT_SUCCESS

/datum/controller/subsystem/server_maint/fire(resumed = FALSE)
	if(!resumed)
		if(list_clear_nulls(GLOB.clients))
			log_world("Found a null in clients list!")
		src.currentrun = GLOB.clients.Copy()
		// VOIDCREW EDIT ADDITION START
		currentrun_index = 1
		visited_clients = list()
		// VOIDCREW EDIT ADDITION END

		var/position_in_loop = (cleanup_ticker / delay) + 1	 //Index at 1, thanks byond

		if(!(position_in_loop % 1)) //If it's a whole number
			var/listname = lists_to_clear[position_in_loop]
			if(list_clear_nulls(lists_to_clear[listname]))
				log_world("Found a null in [listname]!")

		cleanup_ticker++

		var/amount_to_work = length(lists_to_clear)
		if(cleanup_ticker >= amount_to_work * delay) //If we've already done a loop, reset
			cleanup_ticker = 0

	// VOIDCREW EDIT ADDITION START
	else if(isnull(src.currentrun))
		return
	// VOIDCREW EDIT ADDITION END

	var/list/currentrun = src.currentrun
	var/round_started = SSticker.HasRoundStarted()

	var/kick_inactive = CONFIG_GET(flag/kick_inactive)
	var/afk_period
	if(kick_inactive)
		afk_period = CONFIG_GET(number/afk_period)
	// VOIDCREW EDIT CHANGE START
	var/list/connected = GLOB.clients
	var/list/visited = visited_clients
	var/start = currentrun_index
	for(var/index in start to length(currentrun))
		// Check between slots so a disconnect or AFK continue also yields.
		if(index != start && MC_TICK_CHECK)
			currentrun_index = index
			return
		var/client/C = currentrun[index]
		if(QDELETED(C) || visited[C])
			continue
		visited[C] = TRUE
		if((index > length(connected) || connected[index] != C) && !(C in connected))
			continue
		// VOIDCREW EDIT CHANGE END
		//handle kicking inactive players
		if(round_started && kick_inactive && !C.holder && C.is_afk(afk_period))
			var/cmob = C.mob
			if (!isnewplayer(cmob) || !SSticker.queued_players.Find(cmob))
				log_access("AFK: [key_name(C)]")
				to_chat(C, span_userdanger("You have been inactive for more than [DisplayTimeText(afk_period)] and have been disconnected.</span><br><span class='danger'>You may reconnect via the button in the file menu or by <b><u><a href='byond://winset?command=.reconnect'>clicking here to reconnect</a></u></b>."))
				QDEL_IN(C, 1) //to ensure they get our message before getting disconnected
				continue

		if (!(!C || world.time - C.connection_time < PING_BUFFER_TIME || C.inactivity >= (wait-1)))
			winset(C, null, "command=.update_ping+[num2text(world.time+world.tick_lag*TICK_USAGE_REAL/100, 32)]")

	// VOIDCREW EDIT CHANGE START
	src.currentrun = null
	currentrun_index = null
	visited_clients = null
	// VOIDCREW EDIT CHANGE END

/datum/controller/subsystem/server_maint/Shutdown()
	if (fexists("tmp/"))
		fdel("tmp/")
	kick_clients_in_lobby(span_boldannounce("The round came to an end with you in the lobby."), TRUE) //second parameter ensures only afk clients are kicked
	var/server = CONFIG_GET(string/server)
	for(var/thing in GLOB.clients)
		if(!thing)
			continue
		var/client/C = thing
		C?.tgui_panel?.send_roundrestart()
		if(server) //if you set a server location in config.txt, it sends you there instead of trying to reconnect to the same world address. -- NeoFite
			C << link("byond://[server]")


/datum/controller/subsystem/server_maint/OnConfigLoad()
	. = ..()
	if (GLOB.hub_visibility && !world.update_hub_visibility(CONFIG_GET(flag/hub)))
		log_config("BYOND Hub listing is disabled because HUB_PASSWORD is missing.")

/datum/controller/subsystem/server_maint/proc/UpdateHubStatus()
	if(!CONFIG_GET(flag/hub) || !CONFIG_GET(number/max_hub_pop))
		return FALSE //no point, hub / auto hub controls are disabled

	var/max_pop = CONFIG_GET(number/max_hub_pop)

	if(GLOB.clients.len > max_pop)
		world.update_hub_visibility(FALSE)
	else
		world.update_hub_visibility(TRUE)
#undef PING_BUFFER_TIME
