  import { Elysia, t } from 'elysia';
  import cors from '@elysiajs/cors';
  import { cookie } from '@elysiajs/cookie';
  import { jwt } from '@elysiajs/jwt';
  import swagger from '@elysiajs/swagger';
  import sql from './db/database';
  import { Logestic } from 'logestic';
  import { getLawyerIdFromJWT, getUserIdFromJWT, getUserTypeFromJWT } from './functions/handlers'; 
  import { sendEmail } from './utils/email';
  import bcrypt from 'bcryptjs'; // For password hashing
import { payment } from './routes/payments';

  const app = new Elysia({
    name: "ShalishBackend"
  })
  .use(Logestic.preset('common'))
    .use(cors())
    .use(cookie())
    .use(jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET! 
    }))
    .use(swagger())
      .group('/payments', app => app.use(payment))
  
      // --- Authentication Routes (Adapted for 'users' table) ---
      .group('/auth', (app) => app
          .post('/signup', async ({ body, set, jwt, cookie }) => {
              const { password, email, first_name, last_name, user_type, address, nid, bar_number } = body;
              const passwordHash = await bcrypt.hash(password, 10); // Hash password
              const username = first_name.toLowerCase() + last_name.toLowerCase();
              username.replace(/\s/g, ''); // Remove spaces
  
              console.log('Signup request:', body, 'Generated username:', username, 'Password hash', passwordHash);
  
              try {
                  if(user_type === 'client'){
                  const [user] = await sql`
                      INSERT INTO users (username, password_hash, email, first_name, last_name, user_type)
                      VALUES (${username}, ${passwordHash}, ${email}, ${first_name}, ${last_name}, ${user_type})
                      RETURNING user_id, username, email, user_type;
                  `;
                  set.status = 201; // Created
                  return { user };}
                  else if(user_type === 'lawyer'){
                    const [user] = await sql`
                      INSERT INTO users (username, password_hash, email, first_name, last_name, user_type)
                      VALUES (${username}, ${passwordHash}, ${email}, ${first_name}, ${last_name}, ${user_type})
                      RETURNING user_id, username, email, user_type, first_name, last_name, phone_number, address, profile_picture_url`;
                     console.log("User: ", user);
                    const [lawyer] = await sql`
                      INSERT INTO lawyers (user_id, nid, bar_number)
                      VALUES (${user.user_id}, ${nid}, ${bar_number})
                      RETURNING lawyer_id, user_id, bar_number`;
                    console.log("Lawyer: ", lawyer);
                      const token = await jwt.sign({
                        user_id: user.user_id,
                        lawyer_id: lawyer.lawyer_id,
                        username: user.username,
                        userType: user.user_type,
                        email: user.email,
                      });
  
                      cookie.auth_token.set(token, {
                          httpOnly: true,
                          maxAge: 7 * 86400, // 7 days
                          path: '/',
                      });
  
                    set.status = 201; // Created
                    return { user, lawyer, 'token': token };
                  }
              } catch (error: any) {
                  if (error.code === '23505') { // Unique violation error code
                      set.status = 409; // Conflict
                      console.log(error)
                      return { message: 'Credentials exist. Please Sign in', error: error };
                  }
                  set.status = 500;
                  console.log('Error:', error);
                  return { error: 'Signup failed', details: error.message };
              }
          }, {
              body: t.Object({
                  password: t.String(),
                  email: t.String(),
                  first_name: t.Optional(t.String()),
                  last_name: t.Optional(t.String()),
                  bar_number: t.Optional(t.String()),
                  nid: t.Optional(t.String()),
                  user_type: t.String(),
                  // phone_number: t.Optional(t.String()),
              })
          })
  
  
          .post('/login', async ({ body, set, jwt, cookie: ck }) => {
              const { email, password, user_type} = body;
              console.log('Login request:', body);
  
              try {
                  const [user] = await sql`
                      SELECT * FROM users WHERE email = ${email} AND user_type = ${user_type}
                  `;
  
                  if (!user) {
                      set.status = 403;
                      return { error: 'User not found. Please sign up first.' };
                  }
  
                  const passwordMatch = await bcrypt.compare(password, user.password_hash);
                  if (!passwordMatch) {
                      set.status = 401;
                      return { error: 'Invalid credentials' };
                  }
                  let lawyer, token;
                  if(user.user_type === 'lawyer'){
                      [lawyer] = await sql`
                      select * from lawyers where user_id = ${user.user_id}
                      `
                      token = await jwt.sign({
                        user_id: user.user_id,
                        lawyer_id: lawyer.lawyer_id,
                        username: user.username,
                        userType: user.user_type,
                        email: user.email,
                    });
                  }
                  else{
                    token = await jwt.sign({
                        user_id: user.user_id,
                        username: user.username,
                        userType: user.user_type,
                        email: user.email,
                    });
                  }
                  

  
                  ck.auth_token.set(token, {
                      httpOnly: true,
                      maxAge: 7 * 86400, // 7 days
                      path: '/',
                  });
                  set.status = 200;
                  return { message: 'Login successful', token, lawyer,  user: { userId: user.user_id, username: user.username, userType: user.user_type, email: user.email, phone_number: user.phone_number, profile_picture_url : user.profile_picture_url } };
  
              } catch (error) {
                  set.status = 500;
                  return { error: 'Login failed', details: error.message };
              }
          }, {
              body: t.Object({
                  email: t.String(),
                  password: t.String(),
                  user_type: t.String()
              })
          })
  
  
  
          .post('/send-otp', async ({ body }) => {
              const {email} = body;
              console.log("email: ", email);
              const otp = Math.floor(100000 + Math.random() * 900000).toString();
              const otpExpiry = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
              let otpData;
              try{
              var [res] = await sql`
              SELECT user_id, phone_number, is_verified FROM users WHERE email = ${email}
              `;
                console.log("res: ", res);
              if(res.length === 0) {
              return new Response(JSON.stringify({ error: 'User not found' }), {status: 404});
              }
              else if(res.is_verified) {
              return new Response(JSON.stringify({error: 'User already verified' }), {status: 401});
              }
              else if(res.otp_expiry > new Date()) {
              // TODO: uncomment this when SMS API SET, sending sms
              // var responseData = await sms_api_robi(phone_number, otp);
  
              // if(responseData.errorCode === '0') {
              //   otpData = responseData;
              // }
              // return new Response(JSON.stringify({otp: res[0].otp, smsDetails: responseData }), {status: 200});
              return new Response(JSON.stringify({otp: res[0].otp}), {status: 201});
              }
              try{
              const [otpUpdate] = await sql`
                  INSERT INTO OTP(user_id, email, otp_code, expires_at)
                  VALUES (${res.user_id}, ${email}, ${otp}, ${otpExpiry})
                  RETURNING *
              `;
              console.log("OTP inserted successfully for user: ", res.user_id);
              console.log("OTP: ", otp);
  
  
              return new Response(JSON.stringify({
                  smsStatus: JSON.stringify(otpData),
                  body: otpUpdate,
                  message: 'OTP sent successfully',
                  }), {
                  status: 200,
              });
  
              }
              catch(err) {
                  console.error('DB error while inserting otp for user:', err.message);
                  return new Response(JSON.stringify({error: 'Server error, while inserting otp' }), {status: 501});
              }
              }catch
              (err) {
              console.error('DB error while selecting user for /send-otp query error:', err.message);
              // throw new Error('Internal Server Error');
              return new Response(JSON.stringify({error: 'Server error, while selecting user' }), {status: 501});
              }
          }, {
              body: t.Object({ email: t.String()} )
          })
  
          .post('/verify-otp', async ({ body, jwt }) => {
              const { email, otp } = body;
  
              try {
              const [user] = await sql`
                  SELECT * FROM OTP WHERE email = ${email} ORDER BY expires_at DESC LIMIT 1
              `;
              
  
              if (user.otp_code !== Number(otp)) {
                console.error('Invalid or expired OTP, user:', user);
                console.log("real otp: ", user.otp_code, "entered otp: ", otp);
                return new Response(JSON.stringify({ error: 'Invalid or expired OTP' }), { status: 402 });
              }
  
              const [resQ] = await sql`
                  UPDATE users
                  SET is_verified = true
                  WHERE user_id = ${user.user_id} RETURNING *
              `;
              console.log("User verified successfully: ", resQ);
  
              const token = await jwt.sign({
                  userId: resQ.user_id,
                  phone_number: resQ.phone_number,
                  image: resQ.profile_picture_url,
                  username: resQ.name,
              });
              console.log("new user token: ", token);
  
              console.log("User verified successfully: ", resQ);
              return { message: 'Email verified successfully', status: 200, result: resQ, token: JSON.stringify(token) };
              } catch (err) {
              console.error('DB error for /verify-otp :', err.message);
              return { error: 'Internal server or database error', status: 500 };
              }
  
          }, {
              body: t.Object({
              email: t.String(),
              otp: t.String({ minLength: 6, maxLength: 6 })
              })
          })
          //   .post('/upload-picture', async ({jwt, body, headers}) => {
          //       try {
  
          //         const userId = await getUserIdFromJWT(headers, jwt);
          //         if(!userId) { return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401,});}
          //         // Validate and Process File Upload
          //         const file = body.picture;
          //         if (!file) {
          //           return new Response(JSON.stringify({ error: 'No file provided' }), {status: 400});
          //         }
  
          //         // if (!file.type.startsWith('image/')) {
          //         //   return new Response(JSON.stringify({ error: 'Invalid file type' }), {status: 400});
          //         // }
          //         // Optional: Check file size (example: limit to 5MB)
          //         const maxSize = 5 * 1024 * 1024; // 5MB
          //         if (file.size > maxSize) {
          //           return new Response(JSON.stringify({ error: 'File size exceeds limit' }), {
          //             status: 400,
          //           });
          //         }
          //         // Upload to Cloudinary
          //         try {
          //           const buffer = await file.arrayBuffer();
          //           console.log("File info: ", file.type, file.name, file.size);
          //           const result = await cloudinary.uploader.upload(`data:${file.type};base64,${Buffer.from(buffer).toString('base64')}`, {
          //             asset_folder: 'users',
          //             public_id: `user_${userId}`,
          //           });
  
          //           if(result) console.log(`Image upload successful!, res: ${result.secure_url}`)
  
          //           const sqlRes = await sql`
          //           UPDATE public.users
          //           SET image = ${result.secure_url}
          //           WHERE ID = ${userId}
          //           `
  
          //           return new Response(
          //             JSON.stringify({
          //               userId: userId,
          //               message: 'Picture uploaded successfully',
          //               url: result.secure_url,
          //               UploadStatus: sqlRes
          //             }),
          //             { status: 200 }
          //           );
          //         } catch (uploadErr) {
          //           console.error('Cloudinary upload error:', uploadErr);
          //           return new Response(JSON.stringify({ error: 'Failed to upload picture' }), {status: 500});
          //         }
          //       } catch (err) {
          //         console.error('Unexpected error in /upload-picture:', err);
          //         return new Response(JSON.stringify({ error: 'Internal server error' }), {status: 500});
          //       }
          //     },
          //     {
          //       body: t.Object({
          //         picture: t.File({ description: 'User profile picture' }),
          //       }),
          //       type: 'formdata', // Define body type as multipart form-data
          //       required: ['picture'], // Ensure the 'picture' field is included
          //     }
          //   )
  
          .post('/forgot-password', async ({ body }) => {
              const { email } = body;
  
              try {
              const [user] = await sql`
                  SELECT * FROM users WHERE email = ${email}
              `;
  
              if (!user) {
                  throw new Error('User not found');
              }
  
              const token = Math.random().toString(36).slice(2);
              const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  
              await sql`
                  INSERT INTO password_resets (user_id, token, expires_at)
                  VALUES (${user.user_id}, ${token}, ${expiresAt})
              `;
              
              const frontend_url = process.env.FRONTEND_URL || 'https://lawbridge.vercel.app';
              //TODO: send otp for reset password
  
              await sendEmail(
                  email,
                  'Reset Password',
                  `Click here to reset your password: ${frontend_url}/reset-password?token=${token}`
              );
  
              return { message: 'Password reset instructions sent to your email', emailContent: `Click here to reset your password:\n ${frontend_url}/reset-password?token=${token}` };
              } catch (err) {
              console.error('Database query error:', err);
              throw new Error('Internal Server Error');
              }
          }, {
              body: t.Object({
              email: t.String()
              })
          })
  
          .post('/reset-password', async ({ body }) => {
              const { token, newPassword } = body;
  
              try {
              const [reset] = await sql`
                  SELECT * FROM password_resets WHERE token = ${token}
              `;
  
              if (!reset || reset.expires_at < new Date()) {
                  throw new Error('Invalid or expired reset token');
              }
  
              const hashedPassword = await bcrypt.hash(newPassword, 10);
  
              await sql`
                  UPDATE users
                  SET password = ${hashedPassword}
                  WHERE user_id = ${reset.user_id}
              `;
  
              await sql`
                  DELETE FROM password_resets WHERE reset_id = ${reset.reset_id}
              `;
  
              return { message: 'Password reset successfully' };
              } catch (err) {
              console.error('Database query error:', err);
              throw new Error('Internal Server Error');
              }
          }, {
              body: t.Object({
              token: t.String(),
              newPassword: t.String({ minLength: 6 })
              })
          })
  
          // .get('/get-addresses', async ({ body, jwt, headers }) => {
  
          //   const userId = await getUserIdFromJWT(headers, jwt);
          // if(!userId) { return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401,});}
  
          //  }
          // catch{
          //   return new Response(JSON.stringify({ error: 'Failed to get address' }), {status: 500});
  
          // }}
          // )
  
          .put('/set-address', async ({ body, jwt, headers }) => {
              const { address } = body;
            console.log("Address: ", address);
              let userId: string;
              try {
              // Validate JWT Authorization Header
              const userId = await getUserIdFromJWT(headers, jwt);
              if(!userId) { return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401,});}
  
              const [res] = await sql`
              update users set address = ${JSON.stringify(address)} where user_id = ${userId}  returning *
              `;
                console.log("Address set successfully: ", res);
              return { message: 'Address updated successfully', data: JSON.stringify(res) };
              } catch (err) {
              console.error('Database query error:', err);
              throw new Error('Internal Server Error');
              }
  
          },{
              body: t.Object({
              address: t.String()
              }),
          })
  
          .put('/update-profile', async ({ body, jwt, headers }) => {
          try {
              const userId = await getUserIdFromJWT(headers, jwt);
              if (!userId) {
              return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
              }
  
              const { first_name, last_name, phone_number, email, nid, address } = body;
              const updateData = {};
  
              if (first_name) updateData['first_name'] = first_name;
              if (last_name) updateData['last_name'] = last_name;
              if (phone_number) updateData['phone_number'] = phone_number;
              if (email) updateData['email'] = email;
              if (nid) updateData['nid'] = nid;
              if (address) updateData['address'] = JSON.stringify(address); // Store address as JSON string
  
              if (Object.keys(updateData).length === 0) {
              return new Response(JSON.stringify({ message: 'No fields to update' }), { status: 200 });
              }
  
              const [res] = await sql`
              UPDATE users
              SET ${sql(updateData)}
              WHERE user_id = ${userId}
              RETURNING *
              `;
  
              return new Response(JSON.stringify({ message: 'Profile updated successfully',  res }), { status: 200 });
          } catch (error) {
              console.error('Error updating profile:', error);
              return new Response(JSON.stringify({ error: 'Failed to update profile' }), { status: 500 });
          }
          }, {
          body: t.Object({
            first_name: t.Optional(t.String()),
            last_name: t.Optional(t.String()),
              phone_number: t.Optional(t.String()),
              email: t.Optional(t.String()),
              nid: t.Optional(t.String()),
              address: t.Optional(t.Object({
              street: t.String(),
              town: t.String(),
              district: t.String(),
              zip: t.Number()
              }))
          })
          })
  
          .delete('/user/delete', async ({ body, jwt, headers }) => {
          const userId = await getUserIdFromJWT(headers, jwt);
          if(!userId) { return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401,});}
          console.log("User delete approached: ", userId);
          const {password, phone_number} = body;
          try {
              const [user] = await sql`
              SELECT * FROM public.users WHERE user_id = ${userId}
              `;
              
              if(!user) {
              return new Response( JSON.stringify({ error: 'User not found' }), {
                  status: 404,
              });
              }
              console.log("User pass: ", user.password, "Entered:", password);
              const validPassword = await bcrypt.compare(password, user.password_hash);
              if (!validPassword) {
              throw  new Response( JSON.stringify({ error: 'Invalid Password' }), {
                  status: 403,
              });
              }
          } catch (error) {
              console.error('Error fetching user:', error);
              return new Response( JSON.stringify({ error: error.message || error }), {
              status: 500,
              });
          }
  
          try {
              const result = await sql`
              DELETE FROM users WHERE user_id = ${userId} RETURNING *
              `;
              console.log("User deleted successfully: ", result);
              if(result){return new Response(JSON.stringify({ message: 'User deleted successfully', result }), { status: 200 } );}
          } catch (error) {
              console.error('Error deleting user:', error);
              return new Response( JSON.stringify({ error: error.message || error }), {
              status: 500,
              });
          }
  
          }, {
          body: t.Object({email: t.String(), password: t.String()})
          })
              )
  
      // --- Lawyers Routes ---
      .group('/lawyers', app => app
          .get('/', async ({headers, jwt}) => { // Get all lawyers (or with filters later)
            const user = await getUserTypeFromJWT(headers, jwt);
            if(!user) { return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401,});}  
            try {
                const lawyers = await sql`
                    SELECT
                    l.lawyer_id, l.specialization, l.bar_number, l.fees, l.biography, l.rating, l.location, l.practice_areas, l.profile_picture_url, l.office_contact_number, l.nid,
                    u.user_id, u.username, u.email, u.first_name, u.last_name, u.phone_number, u.address, u.created_at as user_created_at
                    FROM lawyers l
                    JOIN users u ON l.user_id = u.user_id
                    ORDER BY l.rating DESC;
                `;
                return new Response(JSON.stringify({lawyers}), {status:200});
              } catch (error) {
                console.error('Error fetching lawyers:', error);
                return new Response(JSON.stringify({ error:   'Failed to fetch lawyers', details: error.message }), {
                    status: 500,
                    headers: { 'Content-Type': 'application/json' } // Explicitly set Content-Type
                });
              }
          })
          .get('/:id', async ({ params }) => { // Get a specific lawyer by ID
              const { id } = params;
              console.log("invoked get lawyer ")
              try {
                  const [lawyer] = await sql`
                  SELECT
                  l.lawyer_id, l.specialization, l.bar_number, l.biography, l.fees, l.rating, l.location, l.practice_areas, 
                  l.profile_picture_url, l.office_contact_number, l.nid,
                  u.user_id, u.username, u.email, u.first_name, u.last_name, u.phone_number, u.address, u.created_at as user_created_at
                  FROM lawyers l
                  JOIN users u ON l.user_id = u.user_id
                  WHERE l.lawyer_id = ${id};
                  `;
                  if (!lawyer) {
                    return new Response(JSON.stringify({ error: 'Lawyer not found' }), {
                        status: 404,
                        headers: { 'Content-Type': 'application/json' }
                    });
                  }
                return JSON.stringify(lawyer); // Return lawyer object directly for Elysia to serialize to JSON
              } catch (error) {
                  console.error('Error fetching lawyer:', error);
                    return new Response(JSON.stringify({ error: 'Failed to fetch lawyer', details: error.message }), {
                        status: 500,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
            })
                  // --- Lawyer Profile Route ---
            .get('/me', async ({ jwt, headers, set }) => {
                try {
                    const lawyerId = await getLawyerIdFromJWT(headers, jwt);
                    const userType = await getUserTypeFromJWT(headers, jwt);
                    if (!lawyerId) {
                        set.status = 401;
                        return { error: 'Unauthorized' };
                    }
                    if(!userType){
                        set.status = 401;
                        return { error: 'You\'re not registered as a Lawyer' };
                    }

                    const [lawyerProfile] = await sql`
                        SELECT
                            l.lawyer_id, l.specialization, l.bar_number, l.biography, l.rating, l.location, l.practice_areas, l.profile_picture_url, l.office_contact_number, l.nid,
                            u.user_id, u.username, u.email, u.first_name, u.last_name, u.phone_number, u.address, u.created_at as user_created_at
                        FROM lawyers l
                        RIGHT JOIN users u ON l.user_id = u.user_id
                        WHERE l.lawyer_id = ${lawyerId};
                    `;

                    if (!lawyerProfile) {
                        set.status = 404;
                        return { error: 'Lawyer profile not found' };
                    }

                    return JSON.stringify(lawyerProfile);
                } catch (error: any) {
                    console.error('Error fetching lawyer profile:', error);
                    set.status = 500;
                    return { error: 'Failed to fetch lawyer profile', details: error.message };
                }
            })
            .post('/add', async ({ jwt, headers, body }) => { // Create a new lawyer
                try {
                    const user_id = await getUserIdFromJWT(headers, jwt);
                    if (!user_id) {
                        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
                    }

                    const {specialization, bar_number, biography, rating, location, practice_areas, profile_picture_url, office_contact_number, nid} = body;
                    const [newLawyer] = await sql`
                        INSERT INTO lawyers (
                            specialization, bar_number, biography, rating, location, practice_areas, profile_picture_url, office_contact_number, nid, user_id
                        ) VALUES (
                            ${specialization}, ${bar_number}, ${biography}, ${rating}, ${location}, ${practice_areas}, ${profile_picture_url}, ${office_contact_number}, ${nid}, ${user_id}
                        ) RETURNING *;
                    `;
                    return new Response(JSON.stringify(newLawyer), { status: 201, headers: { 'Content-Type': 'application/json' } });
                } catch (error) {
                    console.error('Error creating lawyer:', error);
                    return new Response(JSON.stringify({ error: 'Failed to create lawyer', details: error.message }), {
                        status: 500,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
            }, {
                body: t.Object({
                    specialization: t.String(),
                    bar_number: t.String(),
                    biography: t.String(),
                    rating: t.Number(),
                    location: t.String(),
                    practice_areas: t.String(),
                    profile_picture_url: t.String(),
                    office_contact_number: t.String(),
                    nid: t.String(),
                    user_id: t.String()
                })
            })
            .put('/:id', async ({ params, body, headers, jwt }) => { // Update an existing lawyer
                const { id } = params;
                try {
                    const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                    if (!lawyer_id) {
                        return new Response(JSON.stringify({ error: 'Not registered as Lawyer' }), { status: 401 });
                    }
                    const {specialization, bar_number, biography, rating, location, practice_areas, profile_picture_url, office_contact_number, nid} = body;
                    const [updatedLawyer] = await sql`
                        UPDATE lawyers SET
                            specialization = ${specialization},
                            bar_number = ${bar_number},
                            biography = ${biography},
                            rating = ${rating},
                            location = ${location},
                            practice_areas = ${practice_areas},
                            profile_picture_url = ${profile_picture_url},
                            office_contact_number = ${office_contact_number},
                            nid = ${nid}
                        WHERE lawyer_id = ${lawyer_id}
                        RETURNING *;
                    `;
                    if (!updatedLawyer) {
                        return new Response(JSON.stringify({ error: 'Lawyer not found' }), {
                            status: 404,
                            headers: { 'Content-Type': 'application/json' }
                        });
                    }
                    return new Response(JSON.stringify(updatedLawyer), { status: 200, headers: { 'Content-Type': 'application/json' } });
                } catch (error) {
                    console.error('Error updating lawyer:', error);
                    return new Response(JSON.stringify({ error: 'Failed to update lawyer', details: error.message }), {
                        status: 500,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
            }, {
                body: t.Object({
                    specialization: t.String(),
                    bar_number: t.String(),
                    biography: t.String(),
                    rating: t.Number(),
                    location: t.String(),
                    practice_areas: t.String(),
                    profile_picture_url: t.String(),
                    office_contact_number: t.String(),
                    nid: t.String(),
                    user_id: t.String()
                })
            })
            .delete('/:id', async ({ params, body }) => { // Delete a lawyer
                const { id } = params
                const { password , nid, bar_number} = body;
                try {
                    const [deletedLawyer] = await sql`
                        DELETE FROM lawyers
                        WHERE lawyer_id = ${id} AND nid = ${nid} AND bar_number = ${bar_number}
                        RETURNING *;
                    `;
                    if (!deletedLawyer) {
                        return new Response(JSON.stringify({ error: 'Lawyer not found' }), {
                            status: 404,
                            headers: { 'Content-Type': 'application/json' }
                        });
                    }
                    return new Response(JSON.stringify(deletedLawyer), { status: 200, headers: { 'Content-Type': 'application/json' } });
                } catch (error) {
                    console.error('Error deleting lawyer:', error);
                    return new Response(JSON.stringify({ error: 'Failed to delete lawyer', details: error.message }), {
                        status: 500,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
            }, {
                body: t.Object({
                    password: t.String(),
                    bar_number: t.String(),
                    nid: t.String()
                })
            })
            
            .post('/nearby', async ({ body, set }) => {
            const { latitude, longitude, radius } = body;
            console.log(body)

            if (!latitude || !longitude || !radius) {
                set.status = 400;
                return { message: 'Latitude, longitude, and radius are required' };
            }

            const lat = parseFloat(latitude);
            const lon = parseFloat(longitude);
            const rad = parseFloat(radius);

            if (isNaN(lat) || isNaN(lon) || isNaN(rad)) {
                set.status = 400;
                return { message: 'Invalid latitude, longitude, or radius values' };
            }
            console.log('Searching for lawyers within', rad, 'km of', lat, lon);
            // Earth's radius in kilometers
            // const earthRadiusKm = 6371;
            try {
                const result = await sql`
                SELECT
                lawyers.*,
                users.first_name,
                users.last_name,
                users.email,
                users.profile_picture_url,
                users.phone_number
                FROM lawyers
                INNER JOIN users ON lawyers.user_id = users.user_id
                WHERE ST_DWithin(
                geography(ST_MakePoint(longitude, latitude)),
                geography(ST_MakePoint(${lon}, ${lat})),
                ${rad} * 1000
                )
            `;
            console.log('Found: ', result, 'lawyers within', rad, 'km of', lat, lon);
                return { lawyers: result };
            } catch (error) {
                console.error('Database error:', error);
                set.status = 500;
                return { message: 'Failed to fetch lawyers', error: error.message };
            }
            }, {
                body: t.Object({
                    latitude: t.Number(),
                    longitude: t.Number(),
                    radius: t.Number(),
                }),
            })
            .post('/search', async ({body }) => { // Search for lawyers
                let {specialization, location, practice_areas, name} = body
                specialization = specialization || '';  
                location= location || ' ';
                practice_areas = practice_areas || '';
                name = name || '';
                try {
                    const lawyers = await sql`
                        SELECT
                        l.lawyer_id, l.specialization, l.bar_number, l.biography, l.rating, l.location, l.practice_areas, l.profile_picture_url, l.office_contact_number, l.nid,
                        u.user_id, u.username, u.email, u.first_name, u.last_name, u.phone_number, u.address, u.created_at as user_created_at
                        FROM lawyers l
                        JOIN users u ON l.user_id = u.user_id
                        WHERE l.specialization ILIKE ${'%' + specialization + '%'}
                        OR l.location ILIKE ${'%' + location + '%'}
                        OR l.practice_areas ILIKE ${'%' + practice_areas + '%'}
                        OR u.first_name ILIKE ${'%' + name + '%'}
                        OR u.last_name ILIKE ${'%' + name + '%'}
                        ORDER BY l.rating DESC;
                    `;
                    return new Response(JSON.stringify({lawyers}), {status:200});
                } catch (error) {
                    console.error('Error searching lawyers:', error);
                    return new Response(JSON.stringify({ error: 'Failed to search lawyers', details: error.message }), {
                        status: 500,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
            }, {
                body: t.Object({
                    specialization: t.Optional(t.String()),
                    location: t.Optional(t.String()),
                    practice_areas: t.Optional(t.String()),
                    name: t.Optional(t.String()),
                    
                    latitude: t.Optional(t.Number()),
                    longitude: t.Optional(t.Number()),
                    radius: t.Number(),
                })
            })
            .post('/hire', async ({ body, set, jwt, headers }) => {
                try {
                    const userId = await getUserIdFromJWT(headers, jwt);
                    if (!userId) {
                        set.status = 401;
                        return { error: 'Unauthorized' };
                    } 
    
                    const { caseType, caseTitle, court, location, hearingDate, caseFiles, description, lawyer_id } = body;
                    let [lawyer] = await sql`SELECT * FROM public.lawyers WHERE lawyer_id = ${lawyer_id}`;
                    
                    // Check if user is a client, if not create a client profile
                    let [client] = await sql`SELECT * FROM public.clients WHERE user_id = ${userId}`;
                    if (!client) {
                        [client] = await sql`
                            INSERT INTO public.clients (lawyer_id, user_id, due_amount, status) VALUES (${lawyer_id},${userId}, ${lawyer.fees}, 'pending') RETURNING *;
                        `;
                    }
    
                    // const [newCase] = await sql`
                    //     INSERT INTO cases (client_id, lawyer_id, title, description)
                    //     VALUES (${userId},${lawyer_id}, ${caseTitle}, ${description})
                    //     RETURNING *;
                    // `;
                    set.status = 201;
                    return { message: 'Lawyer req submitted successfully', info: client };
                } catch (error: any) {
                    console.error('Error creating case:', error);
                    set.status = 500;
                    return { error: 'Failed to create case', details: error.message };
                }
            }, {
                body: t.Object({
                    caseTitle: t.String(),
                    caseType: t.String(), 
                    court: t.String(), 
                    location: t.String(), 
                    hearingDate: t.Date(), 
                    caseFiles: t.String(), 
                    lawyer_id: t.Integer(),
                    description: t.Optional(t.String())
                })
            })
            // Add Case details (from client )
            // .post('/lawyer/all-req', async ({ body, set, jwt, headers }) => {
            //     try {
            //         const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
            //         if (!lawyer_id) {
            //             set.status = 401;
            //             return { error: 'Unauthorized' };
            //         }
    
            //         // const { caseType, caseTitle, court, location, hearingDate, caseFiles, description, lawyer_id } = body;
            //         let [lawyer] = await sql`SELECT * FROM public.lawyers WHERE lawyer_id = ${lawyer_id}`;
                    
            //         // Check if user is a client, if not create a client profile
            //         let [client] = await sql`SELECT * FROM public.clients WHERE user_id = ${userId}`;
            //         if (!client) {
            //             [client] = await sql`
            //                 INSERT INTO public.clients (lawyer_id, user_id, due_amount, status) VALUES (${lawyer_id},${userId}, ${lawyer.fees}, 'pending') RETURNING *;
            //             `;
            //         }
    
            //         // const [newCase] = await sql`
            //         //     INSERT INTO cases (client_id, lawyer_id, title, description)
            //         //     VALUES (${userId},${lawyer_id}, ${caseTitle}, ${description})
            //         //     RETURNING *;
            //         // `;
            //         set.status = 201;
            //         return { message: 'Lawyer req submitted successfully', info: client };
            //     } catch (error: any) {
            //         console.error('Error creating case:', error);
            //         set.status = 500;
            //         return { error: 'Failed to create case', details: error.message };
            //     }
            // }, {
            //     body: t.Object({
            //         caseTitle: t.String(),
            //         caseType: t.String(), 
            //         court: t.String(), 
            //         location: t.String(), 
            //         hearingDate: t.Date(), 
            //         caseFiles: t.String(), 
            //         lawyer_id: t.Integer(),
            //         description: t.Optional(t.String())
            //     })
            // })
            
            .post('/lawyer', async ({ body, set, jwt, headers }) => {
                try {
                    const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                    if (!lawyer_id) {
                        set.status = 401;
                        return { error: 'Unauthorized' };
                    }
    
                    const { title, description, user_id } = body;
    
                    let [clients] = await sql`SELECT * FROM clients WHERE lawyer_id = ${lawyer_id}`;
                    if (!clients) {
                        [clients] = await sql`
                            INSERT INTO clients (lawyer_id, user_id) VALUES (${lawyer_id}, ${user_id}) RETURNING *;
                        `;
                    }
                    const [newCase] = await sql`
                        INSERT INTO cases (client_id, title, description)
                        VALUES (${clients.client_id}, ${title}, ${description})
                        RETURNING *;
                    `;
                    set.status = 201;
                    return { message: 'Case created successfully', case: newCase, clients: clients };
                } catch (error: any) {
                    console.error('Error creating case:', error);
                    set.status = 500;
                    return { error: 'Failed to create case', details: error.message };
                }
            }, {
                body: t.Object({
                    title: t.String(),
                    user_id : t.Integer(),
                    description: t.Optional(t.String())
                })
            })
            // Update Case (from lawyer or client)
            .put('/client/:id', async ({ params, body, set, jwt, headers }) => {
                const caseId = params.id;
                try {
                    const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                    if (!lawyer_id) {
                        set.status = 401;
                        return { error: 'Unauthorized' };
                    }
                    const user_id = await getUserIdFromJWT(headers, jwt);
    
                    // Basic check: Ensure user is either client or lawyer involved in the case (Enhance authorization later)
                    const [caseData] = await sql`
                        SELECT ca.*, cl.user_id as client_user_id, law.user_id as lawyer_user_id
                        FROM cases ca
                        LEFT JOIN clients cl ON ca.client_id = cl.client_id
                        LEFT JOIN lawyers law ON ca.lawyer_id = law.lawyer_id
                        WHERE ca.case_id = ${caseId};
                    `;
    
                    if (!caseData) {
                        set.status = 404;
                        return { error: 'Case not found' };
                    }
    
                    if (caseData.lawyer_id !== lawyer_id && caseData.lawyer_user_id !== user_id) {
                        set.status = 403;
                        return { error: 'Not authorized to update this case' }; // Basic auth check
                    }
    
    
                    const { title, description, status, client_id } = body; // Allow updating lawyer_id here for assignment
                    const updateData: any = {};
                    if (title) updateData.title = title;
                    if (description) updateData.description = description;
                    if (status) updateData.status = status;
                    if (client_id) updateData.client_id = client_id; // Allow lawyer assignment via update
    
                    const [updatedCase] = await sql`
                        UPDATE cases
                        SET ${sql(updateData)}
                        WHERE case_id = ${caseId}
                        RETURNING *;
                    `;
                    if (!updatedCase) {
                        set.status = 404; // Should not happen if caseData was found but good to handle
                        return { error: 'Case update failed' };
                    }
                    return { message: 'Case updated successfully', case: updatedCase };
    
                } catch (error: any) {
                    console.error('Error updating case:', error);
                    set.status = 500;
                    return { error: 'Failed to update case', details: error.message };
                }
            }, {
                body: t.Object({
                    title: t.Optional(t.String()),
                    description: t.Optional(t.String()),
                    status: t.Optional(t.String()),
                    client_id: t.Optional(t.Integer()) // Lawyer ID to assign
                })
            })
           
      )
      .group('/clients', app => app
        .get('/all', async ({ set, jwt, headers }) => {
            try {
                const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                if (!lawyer_id) {
                    set.status = 401;
                    return { error: 'Unauthorized' };
                }

                const clients = await sql`
                    SELECT c.*, u.first_name, u.last_name, u.email, u.phone_number, u.profile_picture_url FROM clients c, users u WHERE c.status <> 'rejected' and c.lawyer_id = ${lawyer_id} and c.user_id = u.user_id`

                set.status = 200;
                console.log("All clients: ", clients)
                return JSON.stringify(clients);
            } catch (error: any) {
                console.error('Error geting clients:', error);
                set.status = 500;
                return { error: 'Failed to Load cases', details: error.message };
            }
        },)
        
          .get('/:id', async ({ params, set, headers, jwt }) => { // Get a specific client by ID
            const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
            if (!lawyer_id) {
                set.status = 401;
                return { error: 'Unauthorized' };
            }
              const { id } = params;
              try {
                  const [client] = await sql`
                      SELECT
                          c.*,
                          u.user_id, u.username, u.email, u.first_name, u.last_name, u.phone_number, u.address, u.created_at as user_created_at
                      FROM clients c
                      JOIN users u ON c.user_id = u.user_id
                      WHERE c.client_id = ${id} AND c.lawyer_id = ${lawyer_id};
                  `;
                  if (!client) {
                      return new Response(JSON.stringify({ error: 'Client not found' }), { status: 404 });
                  }
                  const cases = await sql`
                  SELECT * FROM CASES WHERE client_id = ${id} AND lawyer_id = ${lawyer_id}
                  `
                  console.log(`All cases for lawyer ${lawyer_id}: `, cases)
                  if(cases) client.cases = cases;

                  return JSON.stringify(client);
              } catch (error) {
                  console.error('Error fetching client:', error);
                  return new Response(JSON.stringify({ error: 'Failed to fetch client', details: error.message }), { status: 500 });
              }
          })
          .post('/add', async ({ body, set, jwt, headers }) => {
                try {
                    const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                    if (!lawyer_id) {
                        set.status = 401;
                        return { error: 'Unauthorized' };
                    }
    
                    const { user_id, due_amount, status } = body;
                    const [client] = await sql`
                        INSERT INTO clients (lawyer_id, user_id, due_amount, status)
                        VALUES (${lawyer_id}, ${user_id}, ${due_amount}, ${status})
                        RETURNING *;
                    `;
                    set.status = 201;
                    return { message: 'Client added successfully', client };
                } catch (error) {
                    console.error('Error adding client:', error);
                    set.status = 500;
                    return { error: 'Failed to add client', details: error.message };
                }
           })
            .put('/:id', async ({ params, body, headers, jwt }) => {
                const { id } = params;
                try {
                    const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                    if (!lawyer_id) {
                        return new Response(JSON.stringify({ error: 'Not registered as Lawyer' }), { status: 401 });
                    }
                    const [client] = await sql`
                        SELECT * FROM clients WHERE client_id = ${id} AND lawyer_id = ${lawyer_id}`

                    const { user_id, due_amount, status } = body;
                    const [updatedClient] = await sql`
                        UPDATE clients SET
                            user_id = ${client.user_id},
                            status = ${status}
                        WHERE client_id = ${id} AND lawyer_id = ${lawyer_id}
                        RETURNING *;
                    `;
                    if (!updatedClient) {
                        return new Response(JSON.stringify({ error: 'Client not found' }), {
                            status: 404,
                            headers: { 'Content-Type': 'application/json' }
                        });
                    }
                    return new Response(JSON.stringify(updatedClient), { status: 200, headers: { 'Content-Type': 'application/json' } });
                } catch (error) {
                    console.error('Error updating client:', error);
                    return new Response(JSON.stringify({ error: 'Failed to update client', details: error.message }), {
                        status: 500,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }}, {
                    body: t.Object({
                        user_id: t.String(),
                        due_amount: t.Number(),
                        status: t.String()
                    })
                })
          // TODO: Add other client routes: list, create, update, delete
      )
      
      // --- Cases Routes ---
      .group('/cases', app => app
        // List all cases (Admin or Lawyer - adjust auth as needed)
        .get('/', async ({ set, jwt, headers }) => {
            try {
                const userId = await getUserIdFromJWT(headers, jwt);
                if (!userId) {
                    set.status = 401;
                    return { error: 'Unauthorized! Login first' };
                }
                const lawyer_id = await getLawyerIdFromJWT(headers, jwt);
                const userType = await getUserTypeFromJWT(headers, jwt);
                if(userType !== 'lawyer'){
                      set.status = 401;
                      return { error: 'Unauthorized! Only for Lawyers' };
                }

                const cases = await sql`
                    SELECT * FROM cases ca WHERE ca.lawyer_id = ${lawyer_id};
                `;
                return JSON.stringify(cases);
            } catch (error: any) {
                console.error('Error fetching all cases:', error);
                set.status = 500;
                return { error: 'Failed to fetch all cases', details: error.message };
            }
        })
        // View Case (by case ID)
        .post('/client', async ({ body, set, jwt, headers }) => {
            try {
                const { title, description, lawyer_id, userId , category} = body;
        
                // Fetch clientId using userId
                const [client] = await sql`
                    SELECT client_id FROM clients WHERE user_id = ${userId};
                `;
        
                if (!client) {
                    set.status = 404;
                    return { error: 'Client not found' };
                }
        
                const clientId = client.client_id;
        
                const [newCase] = await sql`
                    INSERT INTO cases (client_id, lawyer_id, title, description,category)
                    VALUES (${clientId}, ${lawyer_id}, ${title}, ${description}, ${category})
                    RETURNING *;
                `;
                set.status = 201;
                return { message: 'Case created successfully', case: newCase };
            } catch (error: any) {
                console.error('Error creating case:', error);
                set.status = 500;
                return { error: 'Failed to create case', details: error.message };
            }
        }, {
            body: t.Object({
                title: t.String(),
                lawyer_id: t.Integer(),
                description: t.Optional(t.String()),
                userId: t.Integer(),
                category: t.String()
            })
        })
        
        .get('/:id', async ({ params, set, jwt, headers }) => {
            const caseId = params.id;
            try {
                const [caseData] = await sql`
                     SELECT
                      ca.case_id, ca.title, ca.description, ca.created_at, ca.status, ca.assigned_at,
                      cl.client_id,  ca.category, ca.court_name,
                      law.lawyer_id, ca.prosecution, ca.defense, ca.judge
                  FROM cases ca
                  JOIN clients cl ON ca.client_id = cl.client_id
                  LEFT JOIN lawyers law ON ca.lawyer_id = law.lawyer_id
                  WHERE ca.case_id = ${caseId}
                `;
                if (!caseData) {
                    set.status = 404;
                    return { error: 'Case not found' };
                }
                return caseData;
            } catch (error) {
                console.error('Error fetching case:', error);
                set.status = 500;
                return { error: 'Failed to fetch case', details: error.message };
            }
        })
        // Add Case details (from client )
        .put('/lawyers/:id', async ({ params, body, set, jwt, headers }) => {
          const caseId = params.id;
          try {
              const userId = await getUserIdFromJWT(headers, jwt);
              if (!userId) {
                  set.status = 401;
                  return { error: 'Unauthorized' };
              }

              // Basic check: Ensure user is either client or lawyer involved in the case (Enhance authorization later)
              const [caseData] = await sql`
                  SELECT ca.*, cl.user_id as client_user_id, law.user_id as lawyer_user_id
                  FROM cases ca
                  LEFT JOIN clients cl ON ca.client_id = cl.client_id
                  LEFT JOIN lawyers law ON ca.lawyer_id = law.lawyer_id
                  WHERE ca.case_id = ${caseId};
              `;

              if (!caseData) {
                  set.status = 404;
                  return { error: 'Case not found' };
              }

              if (caseData.client_user_id !== userId && caseData.lawyer_user_id !== userId) {
                  set.status = 403;
                  return { error: 'Not authorized to update this case' }; // Basic auth check
              }


              const { title, description, status, lawyer_id } = body; // Allow updating lawyer_id here for assignment
              const updateData: any = {};
              if (title) updateData.title = title;
              if (description) updateData.description = description;
              if (status) updateData.status = status;
              if (lawyer_id) updateData.lawyer_id = lawyer_id; // Allow lawyer assignment via update

              const [updatedCase] = await sql`
                  UPDATE cases
                  SET ${sql(updateData)}
                  WHERE case_id = ${caseId}
                  RETURNING *;
              `;
              if (!updatedCase) {
                  set.status = 404; // Should not happen if caseData was found but good to handle
                  return { error: 'Case update failed' };
              }
              return { message: 'Case updated successfully', case: updatedCase };

          } catch (error: any) {
              console.error('Error updating case:', error);
              set.status = 500;
              return { error: 'Failed to update case', details: error.message };
          }
      }, {
          body: t.Object({
              title: t.Optional(t.String()),
              description: t.Optional(t.String()),
              status: t.Optional(t.String()),
              lawyer_id: t.Optional(t.Integer()) // Lawyer ID to assign
          })
      })
        // Get cases by lawyer ID
        .get('/lawyer/:lawyerId', async ({ params, set, jwt, headers }) => {
            const lawyerId = params.lawyerId;
            try {
                const userId = await getUserIdFromJWT(headers, jwt);
                if (!userId) {
                    set.status = 401;
                    return { error: 'Unauthorized' };
                }

                const cases = await sql`
                    SELECT
                        ca.case_id, ca.client_id, ca.lawyer_id, ca.title, ca.description, ca.created_at, ca.status, ca.assigned_at
                    FROM cases ca
                    WHERE ca.lawyer_id = ${lawyerId};
                `;
                return JSON.stringify({cases});
            } catch (error: any) {
                console.error('Error fetching cases for lawyer:', error);
                set.status = 500;
                return { error: 'Failed to fetch cases for lawyer', details: error.message };
            }
        })
        // Get cases by user ID
        .get('/client/:userId', async ({ params, set, jwt, headers }) => {
            const userId = params.userId;
            try {
                // Fetch clientId using userId
                const [client] = await sql`
                    SELECT client_id FROM clients WHERE user_id = ${userId};
                `;
        
                if (!client) {
                    set.status = 404;
                    return { error: 'Client not found' };
                }
        
                const clientId = client.client_id;
        
                const cases = await sql`
                    SELECT
                        ca.case_id, ca.client_id, ca.lawyer_id, ca.title,ca.category, ca.description, ca.created_at, ca.status, ca.assigned_at
                    FROM cases ca
                    WHERE ca.client_id = ${clientId};
                `;
                return JSON.stringify({ cases });
            } catch (error: any) {
                console.error('Error fetching cases for client:', error);
                set.status = 500;
                return { error: 'Failed to fetch cases for client', details: error.message };
            }
        })
        
    )

  
      // --- Bookings/Appointments Routes ---
      .group('/bookings', app => app
          // Book a lawyer (from user side)
          .post('/lawyer/:lawyerId', async ({ params, set, jwt, headers }) => {
              const lawyerId = params.lawyerId;
              try {
                  const userId = await getUserIdFromJWT(headers, jwt);
                  if (!userId) {
                      set.status = 401;
                      return { error: 'Unauthorized' };
                  }
  
                  // Check if user is a client, if not create a client profile
                  let [client] = await sql`SELECT * FROM clients WHERE user_id = ${userId}`;
                  if (!client) {
                      [client] = await sql`
                          INSERT INTO clients (user_id) VALUES (${userId}) RETURNING *;
                      `;
                  }
  
                  // Create a case for booking (or can have a separate 'bookings' table - for simplicity using case for now)
                  const [newCase] = await sql`
                      INSERT INTO cases (client_id, lawyer_id, title, description, status)
                      VALUES (${client.client_id}, ${lawyerId}, 'Lawyer Booking', 'Initial consultation booking', 'Pending Assignment')
                      RETURNING *;
                  `;
  
                  set.status = 201;
                  return { message: 'Lawyer booked successfully, case created for booking', bookingCase: newCase };
  
              } catch (error: any) {
                  console.error('Error booking lawyer:', error);
                  set.status = 500;
                  return { error: 'Failed to book lawyer', details: error.message };
              }
          })
      )
  
      // --- Appointments Routes ---
      .group('/appointments', app => app
          // Book an appointment with a lawyer
          .post('/lawyer/:lawyerId', async ({ params, body, set, jwt, headers }) => {
              const lawyerId = params.lawyerId;
              try {
                  const userId = await getUserIdFromJWT(headers, jwt);
                  if (!userId) {
                      set.status = 401;
                      return { error: 'Unauthorized' };
                  }
  
                  // Check if user is a client, if not create client profile
                  let [client] = await sql`SELECT * FROM clients WHERE user_id = ${userId}`;
                  if (!client) {
                      [client] = await sql`
                          INSERT INTO clients (user_id) VALUES (${userId}) RETURNING *;
                      `;
                  }
  
                  const { case_id, details, date, time, location, description } = body;
  
                  const [newHearing] = await sql`
                      INSERT INTO hearings (case_id, details, date, time, location, description)
                      VALUES (${case_id}, ${details}, ${date}, ${time}, ${location}, ${description})
                      RETURNING *;
                  `;
  
                  set.status = 201;
                  return JSON.stringify({ message: 'Appointment booked successfully', appointment: newHearing });
  
              } catch (error: any) {
                  console.error('Error booking appointment:', error);
                  set.status = 500;
                  return JSON.stringify({ error: 'Failed to book appointment', details: error.message });
              }
          }, {
              body: t.Object({
                  case_id: t.Integer(), // Case ID for which appointment is booked
                  details: t.String(),
                  date: t.String(), 
                  time: t.String(), 
                  location: t.String(),
                  description: t.Optional(t.String())
              })
          })
          // Get appointments for a lawyer (Lawyer Schedule)
          .get('/lawyer/:lawyerId', async ({ params, set, jwt, headers }) => {
              const lawyerId = params.lawyerId;
              try {
                  const userId = await getUserIdFromJWT(headers, jwt);
                  if (!userId) {
                      set.status = 401;
                      return { error: 'Unauthorized! login first' };
                  }
  
                  const appointments = await sql`
                      SELECT h.*
                      FROM hearings h
                      JOIN cases ca ON h.case_id = ca.case_id
                      WHERE ca.lawyer_id = ${lawyerId};
                  `;
                  return JSON.stringify({appointments});
  
              } catch (error: any) {
                  console.error('Error fetching lawyer appointments:', error);
                  set.status = 500;
                  return { error: 'Failed to fetch lawyer appointments', details: error.message };
              }
          })
          // Get appointments for a user (client)
          .get('/user/:userId', async ({ params, set, jwt, headers }) => {
              const userId = params.userId;
              try {
                //   const currentUserId = await getUserIdFromJWT(headers, jwt);
                //   if (!currentUserId || currentUserId !== userId) {
                //       set.status = 401;
                //       return { error: 'Unauthorized! You are not the user whose appointment this was!' };
                //   }
  
                  const appointments = await sql`
                      SELECT h.*
                      FROM hearings h
                      JOIN cases ca ON h.case_id = ca.case_id
                      JOIN clients cl ON ca.client_id = cl.client_id
                      WHERE cl.user_id = ${userId};
                  `;
                  if(appointments.length === 0){ 
                    return JSON.stringify({ message: 'No appointments found for this user' });
                  }
                  return JSON.stringify({appointments});
  
              } catch (error: any) {
                  console.error('Error fetching user appointments:', error);
                  set.status = 500;
                  return { error: 'Failed to fetch user appointments', details: error.message };
              }
          })
      )
  
      // --- Documents Routes ---
      .group('/docs', app => app
          // Upload document to a case
          .post('/case/:caseId', async ({ params, body, set, jwt, headers }) => {
              const caseId = params.caseId;
              try {
                  const userId = await getUserIdFromJWT(headers, jwt);
                  if (!userId) {
                      set.status = 401;
                      return { error: 'Unauthorized' };
                  }
  
                  const { file_path, document_type } = body; // file_path would be URL or path after upload
  
                  const [newDocument] = await sql`
                      INSERT INTO documents (case_id, user_id, file_path, document_type)
                      VALUES (${caseId}, ${userId}, ${file_path}, ${document_type})
                      RETURNING *;
                  `;
  
                  set.status = 201;
                  return { message: 'Document uploaded successfully', document: newDocument };
  
              } catch (error: any) {
                  console.error('Error uploading document:', error);
                  set.status = 500;
                  return { error: 'Failed to upload document', details: error.message };
              }
          }, {
              body: t.Object({
                  file_path: t.String(), // URL or path to the uploaded file
                  document_type: t.String()
              })
          })
          // Get documents for a case
          .get('/case/:caseId', async ({ params, set, jwt, headers }) => {
              const caseId = params.caseId;
              try {
                  // Optional: Authorization - check if user is part of the case
                  // const userId = await getUserIdFromJWT(headers, jwt);
                  // if (!userId) {
                  //     set.status = 401;
                  //     return { error: 'Unauthorized' };
                  // }
  
                  const documents = await sql`
                      SELECT * FROM documents WHERE case_id = ${caseId};
                  `;
                  return JSON.stringify({documents});
  
              } catch (error: any) {
                  console.error('Error fetching case documents:', error);
                  set.status = 500;
                  return { error: 'Failed to fetch case documents', details: error.message };
              }
          })
      )
   
    // --- Courses Routes ---
    .group('/courses', app => app
        .get('/', async () => { // Get all courses
            try {
                const courses = await sql`
                    SELECT * FROM courses;
                `;
                return JSON.stringify({courses});
            } catch (error) {
                console.error('Error fetching courses:', error);
                return new Response(JSON.stringify({ error: 'Failed to fetch courses', details: error.message }), { status: 500 });
            }
        })
        .get('/:id', async ({ params }) => { // Get a specific course by ID
            const { id } = params;
            try {
                const [course] = await sql`
                    SELECT * FROM courses WHERE course_id = ${id};
                `;
                if (!course) {
                    return new Response(JSON.stringify({ error: 'Course not found' }), { status: 404 });
                }
                return JSON.stringify({course});
            } catch (error) {
                console.error('Error fetching course:', error);
                return new Response(JSON.stringify({ error: 'Failed to fetch course', details: error.message }), { status: 500 });
            }
        })
        // ... (Add other course routes: enroll, list user courses, etc. as needed)
    )

    // --- Chat Messages Route ---
    .group('/chat', app => app
        .get('/:senderId', async ({ params, jwt, headers, set }) => { // Send a chat message
            const receiver_id = await getUserIdFromJWT(headers, jwt);
            if (!receiver_id) {
                set.status = 401;
                return { error: 'Unauthorized' };
            }
            console.log("params", params);
            const { senderId } = params;
            try {
                const [message] = await sql`
                    SELECT * FROM chat_messages  WHERE sender_id = ${senderId} AND  receiver_id= ${receiver_id}
                `;
                set.status = 201;
                return { message };
            } catch (error) {
                console.error('Error sending chat message:', error);
                set.status = 500;
                return { error: 'Failed to receive chat message', details: error.message };
            }
        }
        )
        .post('/', async ({ body, jwt, headers, set }) => { // Send a chat message
            const senderId = await getUserIdFromJWT(headers, jwt);
            if (!senderId) {
                set.status = 401;
                return { error: 'Unauthorized' };
            }
            const { receiver_id, message_text } = body;
            try {
                const [message] = await sql`
                    INSERT INTO chat_messages (sender_id, receiver_id, message_text)
                    VALUES (${senderId}, ${receiver_id}, ${message_text})
                    RETURNING *;
                `;
                set.status = 201;
                return { message };
            } catch (error) {
                console.error('Error sending chat message:', error);
                set.status = 500;
                return { error: 'Failed to send chat message', details: error.message };
            }
        }, {
            body: t.Object({
                receiver_id: t.Integer(),
                message_text: t.String()
            })
        })
        // TODO: (Add other chat routes: get messages, message history, etc. as needed)
    )

    
    .group('/tasks', app => app
        .post('/', async ({ body, set, jwt, headers }) => {
          const { case_id, title, description, due_date } = body;
          try {
            const [task] = await sql`
              INSERT INTO tasks (case_id, title, description, due_date)
              VALUES (${case_id}, ${title}, ${description ?? null}, ${due_date ? due_date : null})
              RETURNING *;
            `;
            set.status = 201;
            return { message: 'Task added successfully', task };
          } catch (error: any) {
            set.status = 500;
            return { error: 'Failed to add task', details: error.message };
          }
        }, {
          body: t.Object({
            case_id: t.Integer(),
            title: t.String(),
            description: t.Optional(t.String()),
            due_date: t.Optional(t.String())
          })
        })
        .patch('/:id/complete', async ({ params, set, jwt, headers }) => {
          try {
            const taskId = params.id;
            console.log("taskId", taskId);
            const [task] = await sql`
              UPDATE tasks
              SET status = 'Completed'
              WHERE task_id = ${taskId}
              RETURNING *;
            `;
            if (!task) {
              set.status = 404;
              return { error: 'Task not found' };
            }
            return { message: 'Task marked as complete', task };
          } catch (error: any) {
            set.status = 500;
            return { error: 'Failed to mark task as complete', details: error.message };
          }
        })
        .patch('/:id/incomplete', async ({ params, set, jwt, headers }) => {
            try {
              const taskId = params.id;
              console.log("taskId", taskId);
              const [task] = await sql`
                UPDATE tasks
                SET status = 'Pending'
                WHERE task_id = ${taskId}
                RETURNING *;
              `;
              if (!task) {
                set.status = 404;
                return { error: 'Task not found' };
              }
              return { message: 'Task marked as incomplete', task };
            } catch (error: any) {
              set.status = 500;
              return { error: 'Failed to mark task as incomplete', details: error.message };
            }
          })
        .get('/:case_id', async ({ params, set, jwt, headers }) => {
            try {
              const tasks = await sql`
                SELECT * FROM tasks
                WHERE case_id = ${params.case_id}
              `;
              set.status = 200;
              return { tasks };
            } catch (error: any) {
              set.status = 500;
              return { error: 'Failed to fetch tasks', details: error.message };
            }
          }, {
            params: t.Object({
              case_id: t.Integer()
            })
          })
      )
      .group('/hearings', app => app
        .post('/', async ({ body, set, jwt, headers }) => {
          const { case_id, date, time, details, location, status } = body;
         
          try {
   
            const [hearing] = await sql`
              INSERT INTO hearings (case_id, date, time, details, location, status) 
                VALUES (${case_id}, ${date}, ${time}, ${details}, ${location}, ${status})
            `;
            set.status = 201;
            return { message: 'Hearing added successfully', hearing };
          } catch (error: any) {
            set.status = 500;
            return { error: 'Failed to add hearing', details: error.message };
          }
        }, {
          body: t.Object({
            case_id: t.Integer(),
            date: t.Date(),
            time: t.String(),
            details: t.String(),
            location: t.String(),
            status: t.String()
            
          })
        })
        .patch('/:id/complete', async ({ params, set, jwt, headers }) => {
          try {
            const [hearing] = await sql`
              UPDATE hearings
              SET status = 'Completed'
              WHERE hearing_id = ${params.id}
              RETURNING *;
            `;
            
            if (!hearing) {
              set.status = 404;
              return { error: 'Hearing not found' };
            }
            return { message: 'Hearing marked as complete', hearing };
          } catch (error: any) {
            set.status = 500;
            return { error: 'Failed to mark hearing as complete', details: error.message };
          }
        })
        
        .get('/case/:case_id', async ({ params, set }) => {
            const case_id = params.case_id;
            try {
                const hearings = await sql`
                    SELECT h.*
                    FROM hearings h
                    WHERE h.case_id = ${case_id};
                `;
                return { hearings };
            } catch (error: any) {
                set.status = 500;
                return { error: 'Failed to fetch hearings for case', details: error.message };
            }
        }, {
            params: t.Object({
                case_id: t.Integer(),
            })
        })
        .get('/user/:user_id', async ({ params, set }) => {
            const userId = params.user_id;
            try {
                // Fetch clientId using userId
                const [client] = await sql`
                    SELECT client_id FROM clients WHERE user_id = ${userId};
                `;
        
                if (!client) {
                    set.status = 404;
                    return { error: 'Client not found' };
                }
        
                const clientId = client.client_id;
        
                const hearings = await sql`
                    SELECT h.*
                    FROM hearings h
                    JOIN cases c ON h.case_id = c.case_id
                    WHERE c.client_id = ${clientId};
                `;
                return { hearings };
            } catch (error: any) {
                set.status = 500;
                return { error: 'Failed to fetch hearings for user', details: error.message };
            }
        }, {
            params: t.Object({
                user_id: t.Integer(),
            })
        })


          .get('/:hearing_id', async ({ params, set }) => {
            try {
              const hearings = await sql`
                SELECT h.*
                FROM hearings h
                
                WHERE h.hearing_id = ${params.hearing_id};
              `;
              const hearing = hearings[0];

              return { hearing };
            } catch (error: any) {
              set.status = 500;
              return { error: 'Failed to fetch hearings details', details: error.message };
            }
          }, {
            params: t.Object({
              hearing_id: t.Integer(),
            })
          })
          .get('/lawyer/:lawyer_id', async ({ params, set }) => {
            try {
              const hearing = await sql`
                SELECT h.*
                FROM hearings h
                JOIN cases c ON h.case_id = c.case_id
                JOIN lawyers law ON c.lawyer_id = law.lawyer_id
                WHERE law.lawyer_id = ${params.lawyer_id};
              `;
              return { hearing };
            } catch (error: any) {
              set.status = 500;
              return { error: 'Failed to fetch hearings for lawyer', details: error.message };
            }
          }, {
            params: t.Object({
              lawyer_id: t.Integer(),
            })
          })

    )

    .get('/', async () => {
      return {
        status: 'Shalish Backend Server is running fine'
      };
    })  
    // .post('/test-hash', async ({ body, set }) => {
    //     const { obj } = body;
    //     const passwordHash = await bcrypt.hash(obj, 10); // Hash password
    //     console.log("Hash: ", passwordHash)   
    //     return   
    // },{
    //     body: t.Object({
    //         obj: t.String()
    //     })
    // })

        .listen({
        port: process.env.PORT || 10101,
        hostname: process.env.HOST || '0.0.0.0',
        idleTimeout: 255}
        );

        console.log(`Shalish Backend Server is running on http://${process.env.HOST}:${process.env.PORT}`);