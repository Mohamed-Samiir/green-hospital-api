const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const config = require('config');
const { User } = require('../models/user');

// Admin users seed data
const adminUsers = [
    {
        name: "حسن صبري",
        email: "hassan@admin.com",
        password: process.env.SEED_ADMIN_PASSWORD,
        isAdmin: true,
        isActive: true
    },
    {
        name: "محمد سمير",
        email: "samir@owner.com",
        password: process.env.SEED_ADMIN_PASSWORD,
        isAdmin: true,
        isActive: true
    },
];

// Regular users for testing (non-admin)
const regularUsers = [];

// Seeded accounts are admins, so refuse weak passwords and remote databases.
function assertSafeToSeed(db) {
    const password = process.env.SEED_ADMIN_PASSWORD || '';
    if (password.length < 12)
        throw new Error('Set SEED_ADMIN_PASSWORD to at least 12 characters.');
    const isLocal = /^mongodb:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(db);
    if (!isLocal && process.env.SEED_ALLOW_REMOTE !== 'true')
        throw new Error('Refusing to seed a remote database. Set SEED_ALLOW_REMOTE=true to override.');
}

async function seedAdminUsers() {
    try {
        // Connect to MongoDB
        const db = config.get('db');
        assertSafeToSeed(db);
        console.log('🔗 Connecting to database...');
        await mongoose.connect(db);
        console.log('✅ Connected to MongoDB successfully');

        console.log('\n🌱 Starting admin users seeding process...\n');

        let createdCount = 0;
        let skippedCount = 0;

        // Seed admin users
        console.log('👑 Seeding Admin Users:');
        console.log('========================');

        for (const userData of adminUsers) {
            try {
                // Check if user already exists
                const existingUser = await User.findOne({ email: userData.email });

                if (existingUser) {
                    console.log(`⚠️  Admin user already exists: ${userData.email} (${userData.name})`);
                    skippedCount++;
                    continue;
                }

                // Hash password
                const salt = await bcrypt.genSalt(10);
                const hashedPassword = await bcrypt.hash(userData.password, salt);

                // Create new user
                const user = new User({
                    name: userData.name,
                    email: userData.email,
                    password: hashedPassword,
                    isAdmin: userData.isAdmin,
                    isActive: userData.isActive
                });

                await user.save();
                console.log(`✅ Created admin user: ${userData.email} (${userData.name})`);
                createdCount++;

            } catch (error) {
                console.error(`❌ Error creating admin user ${userData.email}:`, error.message);
            }
        }

        // Seed regular users
        console.log('\n👤 Seeding Regular Users:');
        console.log('==========================');

        for (const userData of regularUsers) {
            try {
                // Check if user already exists
                const existingUser = await User.findOne({ email: userData.email });

                if (existingUser) {
                    console.log(`⚠️  Regular user already exists: ${userData.email} (${userData.name})`);
                    skippedCount++;
                    continue;
                }

                // Hash password
                const salt = await bcrypt.genSalt(10);
                const hashedPassword = await bcrypt.hash(userData.password, salt);

                // Create new user
                const user = new User({
                    name: userData.name,
                    email: userData.email,
                    password: hashedPassword,
                    isAdmin: userData.isAdmin,
                    isActive: userData.isActive
                });

                await user.save();
                console.log(`✅ Created regular user: ${userData.email} (${userData.name})`);
                createdCount++;

            } catch (error) {
                console.error(`❌ Error creating regular user ${userData.email}:`, error.message);
            }
        }

        // Summary
        console.log('\n📊 Seeding Summary:');
        console.log('===================');
        console.log(`✅ Users created: ${createdCount}`);
        console.log(`⚠️  Users skipped (already exist): ${skippedCount}`);
        console.log(`📝 Total users processed: ${createdCount + skippedCount}`);

        // Display login credentials
        console.log('\n🔑 Login Credentials for Testing:');
        console.log('==================================');
        console.log('Admin Users (can send broadcasts):');
        adminUsers.forEach(user => {
            console.log(`   📧 Email: ${user.email} | 👑 Role: Admin`);
        });

        console.log('\nRegular Users (can receive broadcasts):');
        regularUsers.forEach(user => {
            console.log(`   📧 Email: ${user.email} | 👤 Role: User`);
        });

        console.log('\n🎯 Next Steps:');
        console.log('==============');
        console.log('1. Start the backend server: npm start');
        console.log('2. Start the frontend server: ng serve');
        console.log('3. Navigate to: http://localhost:4200');
        console.log('4. Login with any admin credentials above');
        console.log('5. Test broadcast messaging on the dashboard');

        console.log('\n🚀 Seeding completed successfully!');

    } catch (error) {
        console.error('❌ Error during seeding process:', error.message);
        process.exitCode = 1;
    } finally {
        // Close database connection
        await mongoose.connection.close();
        console.log('🔌 Database connection closed');
        process.exit();
    }
}

// Run the seeding function
if (require.main === module) {
    seedAdminUsers();
}

module.exports = { seedAdminUsers, assertSafeToSeed, adminUsers, regularUsers };
