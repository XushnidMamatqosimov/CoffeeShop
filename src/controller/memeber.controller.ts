import { JsonWebTokenError } from "jsonwebtoken";
import { T } from "../libs/types/common";
import { NextFunction, Request, Response } from "express";
import MemberService from "../model/Member.service";
import Errors, { HttpCode, Message } from "../libs/Errors";
import { logMemberError } from "../libs/utils/member";
import AuthService from "../model/Auth.service";
import { AUTH_TIMER } from "../libs/config";
import { MemberUpdateInput, UserRequest } from "../libs/types/member";

const memberService = new MemberService();
const authService = new AuthService();
const memberController: T = {};
const setAccessCookie = (res: Response, token: unknown) => {
  if (typeof token !== "string" || !token) throw new Error("Invalid access token");
  res.cookie("accessToken", token, {
    maxAge: AUTH_TIMER * 3600 * 1000,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
};

memberController.getCoffeeShop = async (req: Request, res: Response)=>{
  try{
    console.log("getCoffeeShop Controller");
    const coffeeShop = await memberService.getCoffeeShop();
    res.status(HttpCode.OK).json(coffeeShop);
  }catch (err){
    console.log("GetCoffeeShop error", err);
    if(err instanceof Errors) res.send(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

memberController.signup = async (req: Request, res: Response) => {
  try {
    const member = await memberService.signup(req.body);

    // TOKENS AUTHENTICATION
    const resToken = await authService.createToken(member);

    setAccessCookie(res, resToken);
    res.status(HttpCode.CREATED).json({ member: member, accessToken: resToken });
  } catch (error) {
    logMemberError("member-signup", error);
    if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
};

memberController.login = async (req: Request, res: Response) => {
  try {
    const member = await memberService.login(req.body);

    // Token Authentication
    const token = await authService.createToken(member);

    setAccessCookie(res, token);
    res.status(HttpCode.OK).json({ member: member, accessToken: token });
  } catch (error) {
    logMemberError("member-login", error);
    if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
};

memberController.logout = (req: UserRequest, res: Response) => {
  try {
    console.log("LogOut");
    res.clearCookie("accessToken", { path: "/" });
    res.status(HttpCode.OK).json({ logout: true });

  } catch (error) {
    logMemberError("Logout error: ", error);
    if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

memberController.getMemberDetails = async (req: UserRequest, res: Response) => {
  try {
    console.log("getMemberDetails");
    if (!req.member) {
      throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED);
    }
    const result = await memberService.getMemberDetails(req.member);

    res.status(HttpCode.OK).json(result);
  } catch (error) {
    logMemberError("getMemberDetails1 error: ", error);
    if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);

  }
}

memberController.updateMember = async (req: UserRequest, res: Response) => {
  try {
    console.log("UpdateMemberControllerMethod");
    const input: MemberUpdateInput = req.body;
    if (req.file) {
      input.memberImage = req.file.path.replace(/\\/, "/");
    }
    if (!req.member) {
      throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED);
    }
    const updatedUser = await memberService.updateMember(req.member, input);
    res.status(HttpCode.OK).json(updatedUser);
  } catch (error) {
    logMemberError("UpdateMember", error);
    if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

memberController.getTopUsers = async (req: Request, res: Response) => {
  try {
    console.log("Get Top Users");
    const topUsers = await memberService.GetTopUsers();

    res.status(HttpCode.OK).json(topUsers);
  } catch (error) {
    logMemberError("GetTopUsers", error);
    if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

memberController.verifyAuth = async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies["accessToken"]
    if (token) { req.member = await authService.checkAuth(token); if (req.member) setAccessCookie(res, token); }

    if (!req.member) {
      throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED);
    }
    next();
  } catch (error) {
    logMemberError("Error, VerifyAuth", error);
    if (error instanceof JsonWebTokenError) res.status(HttpCode.UNAUTHORIZED).json(new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED));
    else if (error instanceof Errors) res.status(error.code).json(error);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

memberController.retrieveAuth = async (req: UserRequest, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies["accessToken"]
    if (token) { req.member = await authService.checkAuth(token); if (req.member) setAccessCookie(res, token); }

    next();
  } catch (error) {
    logMemberError("Error, retriefeAuth", error);
    next();
  }
}

export default memberController;
