import nodemailer from "nodemailer";

const sendOTPEmail = async (email, fullName, otp) => {
  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false, // true for 465, false for 587
      family: 4, // 👈 Force IPv4 (important for Render)

      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },

      tls: {
        rejectUnauthorized: false,
      },
    });

    const mailOptions = {
      from: `"App Verification" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: `${otp} is your verification code`,
      html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #4F46E5; padding: 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Verify Your Account</h1>
        </div>

        <div style="padding: 30px; background-color: #ffffff;">
          <p style="font-size: 16px; color: #333;">Hi ${fullName},</p>

          <p style="font-size: 16px; color: #555; line-height: 1.5;">
            Use the verification code below to complete your registration.
            This code is valid for <b>10 minutes</b>.
          </p>

          <div style="text-align: center; margin: 30px 0;">
            <span
              style="
                display: inline-block;
                padding: 15px 30px;
                background-color: #f3f4f6;
                color: #4F46E5;
                font-size: 32px;
                font-weight: bold;
                letter-spacing: 5px;
                border-radius: 5px;
                border: 1px dashed #4F46E5;
              "
            >
              ${otp}
            </span>
          </div>

          <p style="font-size: 14px; color: #777; text-align: center;">
            If you didn't request this code, please ignore this email.
          </p>
        </div>

        <div
          style="
            background-color: #f9fafb;
            padding: 15px;
            text-align: center;
            border-top: 1px solid #e0e0e0;
          "
        >
          <p style="font-size: 12px; color: #999; margin: 0;">
            © ${new Date().getFullYear()} Your Company Name.
            All rights reserved.
          </p>
        </div>
      </div>
      `,
    };

    const info = await transporter.sendMail(mailOptions);

    console.log("✅ Email sent:", info.response);

    return info;
  } catch (error) {
    console.error("❌ Mail error:", error);
    throw error;
  }
};

export default sendOTPEmail;
