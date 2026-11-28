import type { TeamAppearance } from '../rink/types';

export const HOME_TEAM: TeamAppearance = {
  id: 'home',
  name: 'EHC Nordstadt',
  shortName: 'NOR',
  primary: '#e0364b',
  secondary: '#ffffff',
  accent: '#ffb3bd',
};

export const AWAY_TEAM: TeamAppearance = {
  id: 'away',
  name: 'SC Frostfalken',
  shortName: 'FRO',
  primary: '#2f6fe4',
  secondary: '#eaf2ff',
  accent: '#9cc4ff',
};

export const TEAMS: TeamAppearance[] = [HOME_TEAM, AWAY_TEAM];
