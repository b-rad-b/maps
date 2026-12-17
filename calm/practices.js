/* Vaivén practices: calming and resourcing scripts only. There is no trauma-memory mode, by design.
   Each step: t = what to do, h = a quieter hint, set = whether a short bilateral set follows.
   Steps that ask you to set something difficult aside (container) have no set, so the movement never runs on distress. */
(function () {
  'use strict';

  const P = {
    calm: {
      name: 'Calm place',
      minutes: 8,
      desc: 'Build a place in your mind you can return to.',
      steps: [
        { t: 'Bring to mind a place, real or imagined, where you feel calm and safe.', h: 'It can be simple: a porch, a creek, a quiet room. If more than one comes up, pick the one that feels easiest.', set: true },
        { t: 'Look around the place. Notice the colors, the light, what is near and what is far.', h: 'Keep the picture loose. No need to get it perfect.', set: true },
        { t: 'Notice the sounds, the air on your skin, any smells. Where in your body do you feel the calm?', h: 'Maybe your chest, your shoulders, your hands. Just notice.', set: true },
        { t: 'Choose one word for this place. Say it to yourself as you picture it.', h: 'This is your cue word. It lets you call the place back during the day, no app needed.', set: true, cue: true }
      ]
    },
    container: {
      name: 'Container',
      minutes: 6,
      desc: 'Set worries aside until a time you choose.',
      steps: [
        { t: 'Imagine a strong container. A safe, a chest, a vault, a sealed jar. Make it as sturdy as you need.', h: 'Notice its size, its material, how it closes.', set: true },
        { t: 'Let whatever is weighing on you go into the container. You don\'t need to look at it or describe it.', h: 'Thoughts, images, feelings, to-dos. They go in as they are. No movement during this step, on purpose.', set: false },
        { t: 'Close the container and seal it. It opens only when you choose, for example with a therapist or at a set time.', h: 'Notice what it feels like with the lid shut.', set: true },
        { t: 'Put the container somewhere far away, or out of sight. Notice how your body feels now.', h: 'If something slips out, simply put it back in.', set: true }
      ]
    },
    helpers: {
      name: 'Helpers',
      minutes: 10,
      desc: 'Call up a nurturing, a protective and a wise figure.',
      steps: [
        { t: 'Bring to mind a nurturing figure: someone, real or imagined, who is kind and caring toward you.', h: 'A person, an animal, a figure from a book or film. Picture them near you.', set: true },
        { t: 'Bring to mind a protective figure: someone strong who is on your side.', h: 'Notice where they stand and how it feels to have them there.', set: true },
        { t: 'Bring to mind a wise figure: someone who sees clearly and has good counsel.', h: 'You don\'t need them to say anything. Just notice their presence.', set: true },
        { t: 'Picture all three around you at once. Notice the support in your body.', h: 'You can call this team back any time.', set: true }
      ]
    },
    reset: {
      name: 'Quick reset',
      minutes: 2,
      desc: 'Slow breathing, then one short set.',
      steps: [
        { t: 'Breathe with the circle: in as it grows, out as it shrinks.', h: 'About 6 breaths a minute, with a longer out-breath. Let your shoulders drop each time you breathe out.', breathe: 3, set: false },
        { t: 'Now picture something that helps you feel steady. Your calm place, a helper, or a good moment.', h: 'One short set, then you\'re done.', set: true }
      ]
    },
    free: {
      name: 'Free set',
      minutes: 1,
      desc: 'Just the light or tones. Butterfly hug optional.',
      steps: [
        { t: 'Free set. Follow the light, or close your eyes and listen to the tones.', h: 'Optional: cross your arms over your chest and tap your shoulders in time, left and right (the butterfly hug).', set: true, free: true }
      ]
    }
  };

  // Today's suggested practice rotates through the three longer practices.
  const ROTATION = ['calm', 'helpers', 'container'];

  const GROUNDING = [
    { n: '5', t: 'things you can see' },
    { n: '4', t: 'things you can feel, like your feet on the floor' },
    { n: '3', t: 'things you can hear' },
    { n: '2', t: 'things you can smell' },
    { n: '1', t: 'slow breath, with a long out-breath' }
  ];

  window.Practices = { P, ROTATION, GROUNDING };
})();
