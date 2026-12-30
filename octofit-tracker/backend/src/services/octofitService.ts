
import { Activity, Team, User, Workout } from '../models/index.js';
import { isValidObjectId } from 'mongoose';

/**
 * Creates a service error that the Express error middleware maps to an HTTP status.
 */
function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

/**
 * Lists all activity records.
 */
export async function listActivities() {
  return Activity.find().lean();
}

/**
 * Validates references and creates a user activity.
 * Points are currently one point per minute.
 */
export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError('Activity input is required', 400);
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (typeof userId !== 'string' || !isValidObjectId(userId)) {
    throw httpError('A valid userId is required', 400);
  }
  if (typeof teamId !== 'string' || !isValidObjectId(teamId)) {
    throw httpError('A valid teamId is required', 400);
  }
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw httpError('Activity type is required', 400);
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 1) {
    throw httpError('Minutes must be a positive number', 400);
  }

  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user) throw httpError('User not found', 404);
  if (!team) throw httpError('Team not found', 404);

  const activity = await Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
  return activity.toObject();
}

/**
 * Lists all teams and their member references.
 */
export async function listTeams() {
  return Team.find().lean();
}

/**
 * Creates a team after validating its members and assigning the team to them.
 */
export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError('Team input is required', 400);
  }

  const { name, mascot, members = [] } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length === 0) {
    throw httpError('Team name is required', 400);
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw httpError('Team mascot is required', 400);
  }
  if (!Array.isArray(members)) {
    throw httpError('Team members must be an array', 400);
  }

  const memberIds = members.map((member) => {
    if (typeof member !== 'string' || !isValidObjectId(member)) {
      throw httpError('Team members must contain valid user IDs', 400);
    }
    return member;
  });
  const existingMembers = await User.find({ _id: { $in: memberIds } }).select('_id').lean();
  if (existingMembers.length !== memberIds.length) {
    throw httpError('One or more team members were not found', 404);
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });

  if (memberIds.length > 0) {
    await User.updateMany(
      { _id: { $in: memberIds } },
      { $set: { team: team._id } },
    );
  }

  return team.toObject();
}

/**
 * Aggregates activity points by team and adds a 1-based rank in descending score order.
 */
export async function getLeaderboard() {
  const totals = await Activity.aggregate<{ _id: unknown; totalPoints: number }>([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    { $sort: { totalPoints: -1 } },
  ]);

  const teamIds = totals.map((total) => total._id);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamNames = new Map<string, string>();
  for (const team of teams) {
    if (team.name) teamNames.set(team._id.toString(), team.name);
  }

  return totals
    .map((total) => {
      const teamId = total._id?.toString();
      if (!teamId) return null;
      const teamName = teamNames.get(teamId);
      return teamName ? { teamName, totalPoints: total.totalPoints } : null;
    })
    .filter((entry): entry is { teamName: string; totalPoints: number } => entry !== null)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

/**
 * Finds workouts for a user by fitness goal, using recent activity as a focus fallback.
 */
export async function suggestWorkouts(userEmail: string) {
  if (!userEmail?.trim()) {
    throw httpError('A user email is required', 400);
  }

  const user = await User.findOne({ email: userEmail.trim().toLowerCase() }).lean();
  if (!user) {
    throw httpError('User not found', 404);
  }

  const recentActivity = await Activity.findOne({ user: user._id })
    .sort({ occurredAt: -1 })
    .lean();

  const activityFocus =
    recentActivity?.type === 'run' ? 'endurance'
      : recentActivity?.type === 'strength' ? 'strength'
        : recentActivity?.type === 'cycle' ? 'endurance'
          : recentActivity?.type === 'walk' ? 'mobility'
            : null;
  const goal = typeof user.fitnessGoal === 'string' ? user.fitnessGoal.trim().toLowerCase() : '';
  const focus = goal || activityFocus;

  let suggestions = focus
    ? await Workout.find({ focus }).limit(1).lean()
    : [];
  if (suggestions.length === 0) {
    suggestions = await Workout.find().limit(1).lean();
  }

  if (suggestions.length === 0) return [];

  const reason = recentActivity?.type
    ? `Matches your ${goal || activityFocus || 'recent'} fitness activity: ${recentActivity.type} activity`
    : `Matches your ${goal || 'fitness'} goal`;

  return suggestions.map((workout) => ({ ...workout, reason }));
}

export { User };
