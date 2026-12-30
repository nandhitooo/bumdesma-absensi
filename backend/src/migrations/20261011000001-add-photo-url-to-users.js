'use strict';

// Path relatif foto profil pegawai, mis. /uploads/foto-profil/<uuid>.jpg.
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const table = await queryInterface.describeTable('users');

    if (!table.photo_url) {
      await queryInterface.addColumn('users', 'photo_url', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Path relatif foto profil pegawai di /uploads/foto-profil',
      });
    }
  },

  down: async (queryInterface) => {
    const table = await queryInterface.describeTable('users');
    if (table.photo_url) {
      await queryInterface.removeColumn('users', 'photo_url');
    }
  },
};
