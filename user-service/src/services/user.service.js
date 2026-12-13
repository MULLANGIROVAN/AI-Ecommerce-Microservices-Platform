const prisma = require('../config/prisma');

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.expose = true;
    this.name = 'HttpError';
  }
}

// Fields a client may set on a profile. Email is never accepted from
// the request body — it always comes from the verified JWT.
const PROFILE_FIELDS = [
  'fullName', 'phone', 'address', 'city', 'state',
  'country', 'postalCode', 'imageUrl',
];

function pickProfileFields(body = {}) {
  const data = {};
  for (const field of PROFILE_FIELDS) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  return data;
}

function toProfileResponse(profile, { includePrivate = true } = {}) {
  const base = {
    id: profile.id,
    fullName: profile.fullName,
    imageUrl: profile.imageUrl,
    city: profile.city,
    country: profile.country,
    createdAt: profile.createdAt,
  };

  if (!includePrivate) return base;

  return {
    ...base,
    email: profile.email,
    phone: profile.phone,
    address: profile.address,
    state: profile.state,
    postalCode: profile.postalCode,
    updatedAt: profile.updatedAt,
  };
}

const userService = {
  async createProfile(email, data) {
    if (!data.fullName || typeof data.fullName !== 'string' || !data.fullName.trim()) {
      throw new HttpError(400, 'fullName is required');
    }

    const existing = await prisma.userProfile.findUnique({ where: { email } });
    if (existing) {
      if (existing.isActive) {
        throw new HttpError(409, 'Profile already exists for this user');
      }
      // Soft-deleted profile: reactivate it with the new data instead of
      // blocking recreation forever.
      const revived = await prisma.userProfile.update({
        where: { email },
        data: { isActive: true, ...pickProfileFields(data) },
      });
      return toProfileResponse(revived);
    }

    const profile = await prisma.userProfile.create({
      data: { email, ...pickProfileFields(data) },
    });

    return toProfileResponse(profile);
  },

  async getMyProfile(email) {
    const profile = await prisma.userProfile.findUnique({ where: { email } });
    if (!profile || !profile.isActive) {
      throw new HttpError(404, 'Profile not found');
    }
    return toProfileResponse(profile);
  },

  async updateMyProfile(email, data) {
    const profile = await prisma.userProfile.findUnique({ where: { email } });
    if (!profile || !profile.isActive) {
      throw new HttpError(404, 'Profile not found');
    }

    const updated = await prisma.userProfile.update({
      where: { email },
      data: pickProfileFields(data),
    });

    return toProfileResponse(updated);
  },

  async deleteMyProfile(email) {
    const profile = await prisma.userProfile.findUnique({ where: { email } });
    if (!profile || !profile.isActive) {
      throw new HttpError(404, 'Profile not found');
    }

    // Soft delete: keep the row but mark inactive.
    await prisma.userProfile.update({
      where: { email },
      data: { isActive: false },
    });
  },

  async getProfileById(id, requester) {
    const profile = await prisma.userProfile.findUnique({ where: { id } });
    if (!profile || !profile.isActive) {
      throw new HttpError(404, 'Profile not found');
    }

    // Owner or ADMIN sees the full profile; other users get public fields only.
    const isOwner = profile.email === requester.email;
    const isAdmin = requester.role === 'ADMIN';

    return toProfileResponse(profile, { includePrivate: isOwner || isAdmin });
  },
};

module.exports = userService;
