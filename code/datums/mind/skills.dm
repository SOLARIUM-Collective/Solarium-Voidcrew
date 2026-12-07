/datum/mind/proc/init_known_skills()
	for (var/type in GLOB.skill_types)
		known_skills[type] = list(SKILL_LEVEL_NONE, 0)

///Return the amount of EXP needed to go to the next level. Returns 0 if max level
/datum/mind/proc/exp_needed_to_level_up(skill)
	var/lvl = update_skill_level(skill)
	if (lvl >= length(SKILL_EXP_LIST)) //If we're already past the last exp threshold
		return 0
	return SKILL_EXP_LIST[lvl+1] - known_skills[skill][SKILL_EXP]

///Adjust experience of a specific skill
/datum/mind/proc/adjust_experience(skill, amt, silent = FALSE, force_old_level = 0)
	var/datum/skill/S = GetSkillRef(skill)
	var/old_level = force_old_level ? force_old_level : known_skills[skill][SKILL_LVL] //Get current level of the S skill
	experience_multiplier = initial(experience_multiplier)
	for(var/key in experience_multiplier_reasons)
		experience_multiplier += experience_multiplier_reasons[key]
	known_skills[skill][SKILL_EXP] = max(0, known_skills[skill][SKILL_EXP] + amt*experience_multiplier) //Update exp. Prevent going below 0
	known_skills[skill][SKILL_LVL] = update_skill_level(skill)//Check what the current skill level is based on that skill's exp
	if(known_skills[skill][SKILL_LVL] > old_level)
		S.level_gained(src, known_skills[skill][SKILL_LVL], old_level, silent)
	else if(known_skills[skill][SKILL_LVL] < old_level)
		S.level_lost(src, known_skills[skill][SKILL_LVL], old_level, silent)

///Set experience of a specific skill to a number
/datum/mind/proc/set_experience(skill, amt, silent = FALSE)
	var/old_level = known_skills[skill][SKILL_EXP]
	known_skills[skill][SKILL_EXP] = amt
	adjust_experience(skill, 0, silent, old_level) //Make a call to adjust_experience to handle updating level

///Set level of a specific skill
/datum/mind/proc/set_level(skill, newlevel, silent = FALSE)
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
	var/oldlevel = known_skills[skill][SKILL_LVL]
// SOLARIUM EDIT END
	var/difference = SKILL_EXP_LIST[newlevel] - SKILL_EXP_LIST[oldlevel]
	adjust_experience(skill, difference, silent)

///Check what the current skill level is based on that skill's exp
/datum/mind/proc/update_skill_level(skill)
	var/i = 0
	for (var/exp in SKILL_EXP_LIST)
		i ++
		if (known_skills[skill][SKILL_EXP] >= SKILL_EXP_LIST[i])
			continue
		return i - 1 //Return level based on the last exp requirement that we were greater than
	return i //If we had greater EXP than even the last exp threshold, we return the last level

///Gets the skill's singleton and returns the result of its get_skill_modifier
/datum/mind/proc/get_skill_modifier(skill, modifier)
	var/datum/skill/S = GetSkillRef(skill)
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
	return S.get_skill_modifier(modifier, get_skill_level(skill))
// SOLARIUM EDIT END

///Gets the player's current level number from the relevant skill
/datum/mind/proc/get_skill_level(skill)
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
#ifdef ASTRAMILITARUM
	var/bonus = 0
	var/list/class_bonuses = astramilitarum_skill_bonuses
	if(class_bonuses)
		bonus += class_bonuses[skill] || 0
	var/list/captain_bonuses = astramilitarum_captain_skill_bonuses
	if(captain_bonuses)
		bonus += captain_bonuses[skill] || 0
	if(bonus)
		return min(known_skills[skill][SKILL_LVL] + bonus, SKILL_LEVEL_MAX)
#endif
// SOLARIUM EDIT END
	return known_skills[skill][SKILL_LVL]

///Gets the player's current exp from the relevant skill
/datum/mind/proc/get_skill_exp(skill)
	return known_skills[skill][SKILL_EXP]

/datum/mind/proc/get_skill_level_name(skill)
	var/level = get_skill_level(skill)
	return SSskills.level_names[level]

/datum/mind/proc/print_levels(user)
	var/list/shown_skills = list()
	for(var/i in known_skills)
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
		if(get_skill_level(i) > SKILL_LEVEL_NONE) //Do we actually have a level in this?
// SOLARIUM EDIT END
			shown_skills += i
	if(!length(shown_skills))
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
		to_chat(user, span_notice("Похоже, у вас нет особенно выдающихся навыков."))
// SOLARIUM EDIT END
		return
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
	var/msg = "[span_info("<EM>Ваши навыки</EM>")]\n<span class='notice'>"
// SOLARIUM EDIT END
	for(var/i in shown_skills)
		var/datum/skill/the_skill = i
// SOLARIUM EDIT START: integrate capped class bonuses and optional XP progression.
		msg += "[initial(the_skill.name)] — [get_skill_level_name(the_skill)]\n"
// SOLARIUM EDIT END
	msg += "</span>"
	to_chat(user, boxed_message(msg))
