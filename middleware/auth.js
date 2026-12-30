const jwt = require("jsonwebtoken");
const config = require("config");
const { User } = require("../models/user");

class AuthError extends Error { }

// Verifies the token, then loads the user so that deleting, deactivating or
// demoting an account takes effect immediately instead of when the token expires.
async function authenticate(token) {
  if (!token) throw new AuthError("Access denied. No token provided.");

  let decoded;
  try {
    decoded = jwt.verify(token, config.get("jwtPrivateKey"), { algorithms: ["HS256"] });
  } catch (ex) {
    throw new AuthError("Invalid token.");
  }
  // Tokens issued before expiry was introduced must not stay valid forever.
  if (!decoded.exp) throw new AuthError("Invalid token.");

  const user = await User.findById(decoded._id).select("name email isAdmin isActive").lean();
  if (!user || user.isActive === false) throw new AuthError("Invalid token.");

  return {
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    isAdmin: user.isAdmin === true,
    exp: decoded.exp
  };
}

module.exports = async function (req, res, next) {
  try {
    req.user = await authenticate(req.header("x-auth-token"));
  } catch (ex) {
    if (ex instanceof AuthError) return res.status(401).send(ex.message);
    return next(ex);
  }
  next();
};

module.exports.authenticate = authenticate;
