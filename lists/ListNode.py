class ListNode():
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def listprint(list):
    while list is not None:
        print(list.val)
        list = list.next


def createlist(niz):
    if not niz:
        return None
    head = ListNode(niz[0])
    cur = head
    for i in range(1, len(niz)):
        cur.next = ListNode(niz[i])
        cur = cur.next  # ovo mi je falilo
    return head

# leetcode problem https://leetcode.com/problems/add-two-numbers/submissions/2174459575/


def addTwoNumbers(l1, l2):
    """
    :type l1: Optional[ListNode]
    :type l2: Optional[ListNode]
    :rtype: Optional[ListNode]
    """

    p = 0
    head = ListNode()
    cur = head
    while (l1 is not None) or (l2 is not None):
        a = (l1.val if l1 != None else 0)
        b = (l2.val if l2 != None else 0)
        cur.val = (a+b+p if (a+b+p) // 10 == 0 else (a+b+p) % 10)

        p = (1 if (a+b+p) >= 10 else 0)
        if (l1 is not None):
            l1 = l1.next

        if (l2 is not None):
            l2 = l2.next

        if (l1 != None) or (l2 != None) or p:
            cur.next = ListNode()
            cur = cur.next
            cur.val = (p if p else 0)
    return head


# niz1 = [2, 4, 3]
# niz2 = [5, 6, 4]

niz1 = [8]
niz2 = [7]

# niz1 = [0]
# niz2 = [0]

# niz1 = [9, 9, 9, 9]
# niz2 = [9, 9, 9, 9, 9, 9, 9]


# niz1 = [3, 4, 5]
# niz2 = [1, 7, 9, 8, 2]

lis1 = createlist(niz1)
lis2 = createlist(niz2)

# listprint(lis1)
# listprint(lis2)

listprint(addTwoNumbers(lis1, lis2))
