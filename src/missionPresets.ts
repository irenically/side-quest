import type { Draft } from './MissionForm'

type MissionPreset = Pick<Draft, 'title' | 'description' | 'category' | 'assignee' | 'place'>

export const missionPresets: readonly MissionPreset[] = [
  {
    title: 'Coffee for two',
    description: 'Make or pick up coffee and take a little time together.',
    category: 'relationship',
    assignee: 'crew',
    place: 'anywhere',
  },
  {
    title: 'Phones down',
    description: 'Pick a moment to hang out together with your phones put away.',
    category: 'crew',
    assignee: 'crew',
    place: 'anywhere',
  },
  {
    title: 'Play with the pet',
    description: 'Pick a favorite toy and make time to play.',
    category: 'pet',
    assignee: 'me',
    place: 'home',
  },
  {
    title: 'Go for a walk',
    description: 'Head out for a little while and pick whichever route feels good.',
    category: 'self',
    assignee: 'me',
    place: 'anywhere',
  },
  {
    title: 'A surprise date',
    description: 'Plan one small surprise you think you’ll both enjoy.',
    category: 'relationship',
    assignee: 'me',
    place: 'anywhere',
  },
  {
    title: 'Cook something together',
    description: 'Pick a dish, split the prep and share what you make.',
    category: 'crew',
    assignee: 'crew',
    place: 'home',
  },
  {
    title: 'Movie night',
    description: 'Pick a movie together and get the snacks ready.',
    category: 'crew',
    assignee: 'crew',
    place: 'home',
  },
  {
    title: 'Discover a new spot',
    description: 'Pick a new café, park or corner of the city and go explore.',
    category: 'crew',
    assignee: 'crew',
    place: 'anywhere',
  },
  {
    title: 'Refill the water bowl',
    description: 'Rinse the bowl and refill it with fresh water.',
    category: 'pet',
    assignee: 'me',
    place: 'home',
  },
  {
    title: 'A proper break',
    description: 'Take a moment for something restful that feels right today.',
    category: 'self',
    assignee: 'me',
    place: 'anywhere',
  },
  {
    title: 'Read a chapter',
    description: 'Find a comfy spot and read a little from a book you enjoy.',
    category: 'self',
    assignee: 'me',
    place: 'anywhere',
  },
  {
    title: 'Send a compliment',
    description: 'Tell your partner one specific thing you appreciate about them.',
    category: 'relationship',
    assignee: 'me',
    place: 'anywhere',
  },
]
