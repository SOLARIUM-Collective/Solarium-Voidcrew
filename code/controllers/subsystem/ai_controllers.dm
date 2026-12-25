/// The subsystem used to tick [/datum/ai_controllers] instances. Handling the re-checking of plans.
SUBSYSTEM_DEF(ai_controllers)
	name = "AI Controller Ticker"
	flags = SS_POST_FIRE_TIMING|SS_BACKGROUND
	priority = FIRE_PRIORITY_NPC
	dependencies = list(
		/datum/controller/subsystem/movement/ai_movement,
	)
	wait = 0.5 SECONDS //Plan every half second if required, not great not terrible.
	runlevels = RUNLEVEL_GAME | RUNLEVEL_POSTGAME
	///type of status we are interested in running
	var/planning_status = AI_STATUS_ON
	/// The average tick cost of all active AI, calculated on fire.
	var/our_cost
	/// The tick cost of all currently processed AI, being summed together
	var/summing_cost
	// VOIDCREW EDIT ADDITION START
	/// Order at the start of this pass. New members wait until the next pass.
	var/list/planning_run
	/// Consume only the first slot for a controller, even if the source has duplicates.
	var/list/planning_seen
	/// Next position to inspect, independent of changes to the live status list.
	var/planning_index
	// VOIDCREW EDIT ADDITION END

/datum/controller/subsystem/ai_controllers/Initialize()
	setup_subtrees()
	return SS_INIT_SUCCESS

/datum/controller/subsystem/ai_controllers/stat_entry(msg)
	var/list/planning_list = GLOB.ai_controllers_by_status[planning_status]
	msg = "\n  Planning AIs:[length(planning_list)]/[round(our_cost,1)]%"
	return ..()

/datum/controller/subsystem/ai_controllers/fire(resumed)
	// VOIDCREW EDIT CHANGE START: keep planning progress across MC pauses.
	var/timer = TICK_USAGE_REAL
	var/list/active = GLOB.ai_controllers_by_status[planning_status]
	if(!resumed)
		summing_cost = 0
		planning_run = active.Copy()
		planning_seen = list()
		planning_index = 1
	else if(isnull(planning_run))
		return

	var/list/run = planning_run
	var/list/seen = planning_seen
	var/count = length(run)
	var/live_index = planning_index
	var/realigned = FALSE
	for(var/index in planning_index to count)
		var/datum/ai_controller/controller = run[index]
		if(!QDELETED(controller) && !seen[controller])
			seen[controller] = TRUE
			var/can_plan = controller.ai_status == planning_status && controller.able_to_plan
			// Realign once per slice after a shift. Further mismatches only need a membership test.
			if(can_plan && (live_index > length(active) || active[live_index] != controller))
				if(realigned)
					can_plan = (controller in active)
				else
					live_index = active.Find(controller)
					realigned = TRUE
					can_plan = live_index != 0
			if(can_plan)
				controller.SelectBehaviors(wait * 0.1)
				if(!QDELETED(controller) && !length(controller.current_behaviors))
					controller.planning_failed()

		live_index++
		if(index < count && MC_TICK_CHECK)
			planning_index = index + 1
			summing_cost += TICK_DELTA_TO_MS(TICK_USAGE_REAL - timer)
			return

	planning_run = null
	planning_seen = null
	planning_index = null
	summing_cost += TICK_DELTA_TO_MS(TICK_USAGE_REAL - timer)
	our_cost = MC_AVERAGE(our_cost, summing_cost)
	// VOIDCREW EDIT CHANGE END

///Creates all instances of ai_subtrees and assigns them to the ai_subtrees list.
/datum/controller/subsystem/ai_controllers/proc/setup_subtrees()
	if(length(GLOB.ai_subtrees))
		return
	for(var/subtree_type in subtypesof(/datum/ai_planning_subtree))
		var/datum/ai_planning_subtree/subtree = new subtree_type
		GLOB.ai_subtrees[subtree_type] = subtree

///Called when the max Z level was changed, updating our coverage.
/datum/controller/subsystem/ai_controllers/proc/on_max_z_changed()
	if(!length(GLOB.ai_controllers_by_zlevel))
		GLOB.ai_controllers_by_zlevel = new /list(world.maxz,0)
	while (GLOB.ai_controllers_by_zlevel.len < world.maxz)
		GLOB.ai_controllers_by_zlevel.len++
		GLOB.ai_controllers_by_zlevel[GLOB.ai_controllers_by_zlevel.len] = list()
