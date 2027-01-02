/// The terminal palette belongs to the player and survives character slot changes.
/datum/preference/choiced/lobby_theme
	category = PREFERENCE_CATEGORY_GAME_PREFERENCES
	savefile_identifier = PREFERENCE_PLAYER
	savefile_key = "lobby_theme"

/datum/preference/choiced/lobby_theme/init_possible_values()
	return list("green", "amber", "syndicate", "blue", "white", "pink", "orange", "custom")

/datum/preference/choiced/lobby_theme/create_default_value()
	return "green"

/datum/preference/color/lobby_custom_color
	category = PREFERENCE_CATEGORY_GAME_PREFERENCES
	savefile_identifier = PREFERENCE_PLAYER
	savefile_key = "lobby_custom_color"

/datum/preference/color/lobby_custom_color/create_default_value()
	return "#7effbf"

/datum/preference/color/lobby_custom_color/is_accessible(datum/preferences/preferences)
	return ..() && preferences.read_preference(/datum/preference/choiced/lobby_theme) == "custom"
