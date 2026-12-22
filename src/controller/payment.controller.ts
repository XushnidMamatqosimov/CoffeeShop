import { Response } from "express";
import Errors, { HttpCode, Message } from "../libs/Errors";
import { UserRequest } from "../libs/types/member";
import { T } from "../libs/types/common";
import PaymentService from "../model/Payment.service";
const service = new PaymentService();
function member(req: UserRequest): string { if (!req.member) throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED); return String(req.member._id); }
function fail(res: Response, error: unknown) { if (error instanceof Errors) res.status(error.code).json(error); else res.status(500).json(Errors.standard); }
const paymentController: T = {
  confirm: async (req: UserRequest, res: Response) => { try { res.json(await service.confirm(member(req), String(req.params.orderId), req.body)); } catch (e) { fail(res,e); } },
  get: async (req: UserRequest, res: Response) => { try { res.json(await service.get(member(req), String(req.params.orderId))); } catch (e) { fail(res,e); } },
  list: async (req: UserRequest, res: Response) => { try { res.json({ cards: await service.list(member(req)) }); } catch (e) { fail(res,e); } },
  save: async (req: UserRequest, res: Response) => { try { res.status(201).json({ card: await service.save(member(req), req.body) }); } catch (e) { fail(res,e); } },
  setDefault: async (req: UserRequest, res: Response) => { try { res.json({ cards: await service.setDefault(member(req), String(req.params.cardId)) }); } catch (e) { fail(res,e); } },
  remove: async (req: UserRequest, res: Response) => { try { await service.remove(member(req), String(req.params.cardId)); res.json({ removed: true }); } catch (e) { fail(res,e); } },
};

export default paymentController;
