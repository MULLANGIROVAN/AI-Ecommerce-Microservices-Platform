const userService = require('../services/user.service');

const userController = {
  async createProfile(req, res, next) {
    try {
      const profile = await userService.createProfile(req.user.email, req.body);
      res.status(201).json(profile);
    } catch (err) {
      next(err);
    }
  },

  async getMyProfile(req, res, next) {
    try {
      const profile = await userService.getMyProfile(req.user.email);
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  },

  async updateMyProfile(req, res, next) {
    try {
      const profile = await userService.updateMyProfile(req.user.email, req.body);
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  },

  async deleteMyProfile(req, res, next) {
    try {
      await userService.deleteMyProfile(req.user.email);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },

  async getProfileById(req, res, next) {
    try {
      const profile = await userService.getProfileById(req.params.id, req.user);
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = userController;
