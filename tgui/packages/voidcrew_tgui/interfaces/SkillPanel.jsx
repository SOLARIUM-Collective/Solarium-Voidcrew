import {
  Box,
  Button,
  LabeledList,
  ProgressBar,
  Section,
} from 'tgui-core/components';

import { useBackend } from 'tgui/backend';
import { Window } from 'tgui/layouts';

const skillgreen = {
  color: 'lightgreen',
  fontWeight: 'bold',
};

const skillyellow = {
  color: '#FFDB58',
  fontWeight: 'bold',
};

export const SkillPanel = (props) => {
  const { act, data } = useBackend();
  const skills = data.skills || [];
  return (
    <Window title="Управление навыками" width={600} height={500}>
      <Window.Content scrollable>
        <Section title={skills.playername}>
          <LabeledList>
            {skills.map((skill) => (
              <LabeledList.Item key={skill.name} label={skill.name}>
                <span style={skillyellow}>{skill.desc}</span>
                <br />
                <Level skill_lvl_num={skill.lvlnum} skill_lvl={skill.lvl} />
                <br />
                Всего опыта: [{skill.exp} XP]
                <br />
                Опыта до следующего уровня:
                {skill.exp_req !== 0 ? (
                  <span>
                    [{skill.exp_prog} / {skill.exp_req}]
                  </span>
                ) : (
                  <span style={skillgreen}>[МАКС.]</span>
                )}
                <br />
                Общий прогресс навыка: [{skill.exp} / {skill.max_exp}]
                <ProgressBar value={skill.exp_percent} color="good" />
                <br />
                <Button
                  content="Изменить опыт"
                  onClick={() =>
                    act('adj_exp', {
                      skill: skill.path,
                    })
                  }
                />
                <Button
                  content="Задать опыт"
                  onClick={() =>
                    act('set_exp', {
                      skill: skill.path,
                    })
                  }
                />
                <Button
                  content="Задать уровень"
                  onClick={() =>
                    act('set_lvl', {
                      skill: skill.path,
                    })
                  }
                />
                <br />
                <br />
              </LabeledList.Item>
            ))}
          </LabeledList>
        </Section>
      </Window.Content>
    </Window>
  );
};

const Level = (props) => {
  const { skill_lvl_num, skill_lvl } = props;
  return (
    <Box inline>
      Уровень: [
      <Box inline bold textColor={`hsl(${skill_lvl_num * 50}, 50%, 50%)`}>
        {skill_lvl}
      </Box>
      ]
    </Box>
  );
};
